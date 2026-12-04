import { type MailEnv, sendMail, type Mail } from "./mail";

export type EventInfo = {
	title: string;
	start_date: string;
	end_date: string;
	start_time: string | null;
	location: string | null;
	note: string | null;
};
export type Notice = { kind: "invited" | "changed" | "cancelled" | "removed" | "reminder"; userIds: number[] };

const HEADLINE: Record<Notice["kind"], string> = {
	invited: "คุณถูกชวนเข้านัด",
	changed: "นัดมีการแก้ไข",
	cancelled: "นัดถูกยกเลิก",
	removed: "คุณถูกนำออกจากนัด",
	reminder: "พรุ่งนี้มีนัด",
};

// วันที่ตามเวลาไทย (UTC+7)
export const thaiDate = (addDays = 0) => new Date(Date.now() + (7 + addDays * 24) * 3_600_000).toISOString().slice(0, 10);

const showDate = (key: string) =>
	new Date(`${key}T00:00:00Z`).toLocaleDateString("th-TH", { dateStyle: "full", timeZone: "UTC" });

function compose(env: MailEnv, kind: Notice["kind"], event: EventInfo) {
	const lines = [
		`${HEADLINE[kind]}: ${event.title}`,
		"",
		`วันที่: ${showDate(event.start_date)}${event.end_date !== event.start_date ? ` ถึง ${showDate(event.end_date)}` : ""}`,
		event.start_time && `เวลา: ${event.start_time} น.`,
		event.location && `สถานที่: ${event.location}`,
		event.note && `โน้ต: ${event.note}`,
		env.APP_URL && `\nดูรายละเอียดและตอบรับ: ${env.APP_URL}`,
		"\nปิดการแจ้งเตือนได้ที่หน้า ตั้งค่า",
	];
	return {
		subject: `${HEADLINE[kind]}: ${event.title}`.replace(/[\r\n]+/g, " "),
		body: lines.filter((line) => typeof line === "string").join("\n"),
	};
}

// สร้างอีเมลให้เฉพาะคนที่มีอีเมลและเปิดการแจ้งเตือน
export async function buildMails(env: MailEnv, event: EventInfo, notices: Notice[]) {
	const mails: Mail[] = [];
	for (const { kind, userIds } of notices) {
		if (!userIds.length) continue;
		const { results } = await env.DB.prepare(
			"SELECT email FROM users WHERE notify = 1 AND email IS NOT NULL AND id IN (SELECT value FROM json_each(?))",
		).bind(JSON.stringify(userIds)).all<{ email: string }>();
		const content = compose(env, kind, event);
		mails.push(...results.map((u) => ({ to: u.email, ...content })));
	}
	return mails;
}

export async function notify(env: MailEnv, event: EventInfo, notices: Notice[]) {
	if (event.end_date < thaiDate()) return; // นัดที่ผ่านไปแล้วไม่ต้องแจ้ง
	await sendMail(env, await buildMails(env, event, notices));
}

// เรียกโดย cron วันละครั้ง
export async function sendReminders(env: MailEnv) {
	const { results } = await env.DB.prepare(
		`SELECT id, title, start_date, end_date, start_time, location, note FROM events
		 WHERE start_date = ? AND reminded_for IS NOT start_date`,
	).bind(thaiDate(1)).all<EventInfo & { id: number }>();
	if (!results.length) return;

	const mails: Mail[] = [];
	for (const event of results) {
		const people = await env.DB.prepare("SELECT user_id FROM event_participants WHERE event_id = ? AND status != 'no'")
			.bind(event.id).all<{ user_id: number }>();
		mails.push(...(await buildMails(env, event, [{ kind: "reminder", userIds: people.results.map((p) => p.user_id) }])));
	}
	if (await sendMail(env, mails)) {
		await env.DB.batch(results.map((e) => env.DB.prepare("UPDATE events SET reminded_for = start_date WHERE id = ?").bind(e.id)));
	}
}

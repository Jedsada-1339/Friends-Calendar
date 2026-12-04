import { Hono } from "hono";
import { type AppEnv, readJson, requireLogin, text } from "./auth";
import { type EventInfo, notify } from "./notify";

export const events = new Hono<AppEnv>();
events.use("*", requireLogin);

const isDate = (s: string) => {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
	const d = new Date(`${s}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s); // กันวันอย่าง 02-30
};

// ตรวจข้อมูลจากฟอร์มสร้าง/แก้ไขนัด
function parseEvent(body: Record<string, unknown>) {
	const title = text(body.title);
	const startDate = text(body.startDate);
	const endDate = text(body.endDate) || startDate;
	const startTime = text(body.startTime) || null;
	const location = text(body.location) || null;
	const note = text(body.note) || null;
	const ids = body.participantIds ?? [];

	if (!title || title.length > 100) return { error: "กรุณาใส่ชื่อนัด (ไม่เกิน 100 ตัว)" };
	if (!isDate(startDate) || !isDate(endDate)) return { error: "วันที่ไม่ถูกต้อง" };
	if (endDate < startDate) return { error: "วันจบต้องไม่ก่อนวันเริ่ม" };
	if (startTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) return { error: "เวลาไม่ถูกต้อง" };
	if ((location?.length ?? 0) > 200) return { error: "สถานที่ยาวเกิน 200 ตัว" };
	if ((note?.length ?? 0) > 2000) return { error: "โน้ตยาวเกิน 2000 ตัว" };
	if (!Array.isArray(ids) || ids.length > 100 || !ids.every((id) => Number.isInteger(id))) {
		return { error: "รายชื่อผู้เข้าร่วมไม่ถูกต้อง" };
	}
	return { data: { title, startDate, endDate, startTime, location, note, ids: ids as number[] } };
}

const toInfo = (d: NonNullable<ReturnType<typeof parseEvent>["data"]>): EventInfo => ({
	title: d.title,
	start_date: d.startDate,
	end_date: d.endDate,
	start_time: d.startTime,
	location: d.location,
	note: d.note,
});

async function participantIds(db: D1Database, eventId: number) {
	const { results } = await db.prepare("SELECT user_id FROM event_participants WHERE event_id = ?").bind(eventId).all<{ user_id: number }>();
	return results.map((r) => r.user_id);
}

// นัดทั้งหมดที่คาบเกี่ยวกับเดือนที่ขอ: /api/events?month=2026-12
events.get("/", async (c) => {
	const month = c.req.query("month") ?? "";
	if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return c.json({ error: "ระบุ month เป็น YYYY-MM" }, 400);
	const first = `${month}-01`;
	const where = "e.start_date <= date(?1, '+1 month', '-1 day') AND e.end_date >= ?1";

	const [list, people] = await c.env.DB.batch<Record<string, unknown>>([
		c.env.DB.prepare(
			`SELECT e.id, e.title, e.start_date, e.end_date, e.start_time, e.location, e.note, e.created_by
			 FROM events e WHERE ${where} ORDER BY e.start_date, e.start_time, e.id`,
		).bind(first),
		c.env.DB.prepare(
			`SELECT p.event_id, p.user_id, u.display_name, p.status
			 FROM event_participants p
			 JOIN events e ON e.id = p.event_id
			 JOIN users u ON u.id = p.user_id
			 WHERE ${where} ORDER BY u.display_name`,
		).bind(first),
	]);

	return c.json({
		events: list.results.map((e) => ({ ...e, participants: people.results.filter((p) => p.event_id === e.id) })),
	});
});

events.post("/", async (c) => {
	const { data, error } = parseEvent(await readJson(c));
	if (!data) return c.json({ error }, 400);
	const me = c.get("user").id;
	const ids = JSON.stringify([me, ...data.ids]); // คนสร้างอยู่ในนัดเสมอ

	// batch ของ D1 เป็น transaction: ถ้าคำสั่งใดพัง จะไม่บันทึกเลย
	const [created] = await c.env.DB.batch<{ id: number }>([
		c.env.DB.prepare(
			`INSERT INTO events (title, start_date, end_date, start_time, location, note, created_by)
			 VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
		).bind(data.title, data.startDate, data.endDate, data.startTime, data.location, data.note, me),
		c.env.DB.prepare(
			`INSERT INTO event_participants (event_id, user_id, status)
			 SELECT (SELECT seq FROM sqlite_sequence WHERE name = 'events'), id,
			        CASE WHEN id = ?1 THEN 'yes' ELSE 'pending' END
			 FROM users WHERE id IN (SELECT value FROM json_each(?2))`,
		).bind(me, ids),
	]);
	const id = created.results[0].id;
	const invited = (await participantIds(c.env.DB, id)).filter((u) => u !== me);
	// ส่งอีเมลเบื้องหลัง ไม่ให้หน้าเว็บต้องรอ
	c.executionCtx.waitUntil(notify(c.env, toInfo(data), [{ kind: "invited", userIds: invited }]));
	return c.json({ id }, 201);
});

// แก้ไข/ลบได้เฉพาะคนสร้างและ admin
async function findOwned(db: D1Database, id: number, user: AppEnv["Variables"]["user"]) {
	const event = await db.prepare(
		"SELECT created_by, title, start_date, end_date, start_time, location, note FROM events WHERE id = ?",
	).bind(id).first<EventInfo & { created_by: number }>();
	if (!event) return { error: "ไม่พบนัดนี้", status: 404 as const };
	if (event.created_by !== user.id && user.role !== "admin") {
		return { error: "แก้ไขได้เฉพาะคนสร้างนัดหรือ admin", status: 403 as const };
	}
	return { event };
}

events.put("/:id", async (c) => {
	const id = Number(c.req.param("id"));
	const found = await findOwned(c.env.DB, id, c.get("user"));
	if (!found.event) return c.json({ error: found.error }, found.status);
	const { data, error } = parseEvent(await readJson(c));
	if (!data) return c.json({ error }, 400);
	const ids = JSON.stringify([found.event.created_by, ...data.ids]);

	const before = await participantIds(c.env.DB, id);
	await c.env.DB.batch([
		c.env.DB.prepare(
			"UPDATE events SET title = ?, start_date = ?, end_date = ?, start_time = ?, location = ?, note = ? WHERE id = ?",
		).bind(data.title, data.startDate, data.endDate, data.startTime, data.location, data.note, id),
		c.env.DB.prepare(
			"DELETE FROM event_participants WHERE event_id = ?1 AND user_id NOT IN (SELECT value FROM json_each(?2))",
		).bind(id, ids),
		// OR IGNORE: คนเดิมยังเก็บคำตอบไว้ คนใหม่เป็น pending
		c.env.DB.prepare(
			`INSERT OR IGNORE INTO event_participants (event_id, user_id)
			 SELECT ?1, id FROM users WHERE id IN (SELECT value FROM json_each(?2))`,
		).bind(id, ids),
	]);

	const after = await participantIds(c.env.DB, id);
	const info = toInfo(data);
	const changed = (Object.keys(info) as (keyof EventInfo)[]).some((key) => info[key] !== found.event[key]);
	const me = c.get("user").id; // คนที่กดแก้ไม่ต้องได้อีเมล
	const others = (list: number[]) => list.filter((u) => u !== me);
	c.executionCtx.waitUntil(
		notify(c.env, info, [
			{ kind: "invited", userIds: others(after.filter((u) => !before.includes(u))) },
			{ kind: "changed", userIds: changed ? others(after.filter((u) => before.includes(u))) : [] },
			{ kind: "removed", userIds: others(before.filter((u) => !after.includes(u))) },
		]),
	);
	return c.json({ ok: true });
});

events.delete("/:id", async (c) => {
	const id = Number(c.req.param("id"));
	const found = await findOwned(c.env.DB, id, c.get("user"));
	if (!found.event) return c.json({ error: found.error }, found.status);
	const people = (await participantIds(c.env.DB, id)).filter((u) => u !== c.get("user").id);
	await c.env.DB.prepare("DELETE FROM events WHERE id = ?").bind(id).run();
	c.executionCtx.waitUntil(notify(c.env, found.event, [{ kind: "cancelled", userIds: people }]));
	return c.json({ ok: true });
});

// ตอบรับได้เฉพาะคำตอบของตัวเอง
events.post("/:id/rsvp", async (c) => {
	const status = text((await readJson(c)).status);
	if (!["yes", "no", "maybe"].includes(status)) return c.json({ error: "คำตอบไม่ถูกต้อง" }, 400);
	const result = await c.env.DB.prepare("UPDATE event_participants SET status = ? WHERE event_id = ? AND user_id = ?")
		.bind(status, Number(c.req.param("id")), c.get("user").id).run();
	if (!result.meta.changes) return c.json({ error: "คุณไม่ได้อยู่ในนัดนี้" }, 403);
	return c.json({ ok: true });
});

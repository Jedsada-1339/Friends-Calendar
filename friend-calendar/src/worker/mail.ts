export type Mail = { to: string; subject: string; body: string };

// ตั้งค่าด้วย secret (บนเว็บจริง) หรือไฟล์ .dev.vars (ในเครื่อง)
export type MailEnv = Env & { MAIL_WEBHOOK_URL?: string; MAIL_SECRET?: string; APP_URL?: string };

// ส่งผ่าน Google Apps Script รวมเป็นคำขอเดียว คืน true เมื่อส่งครบ
export async function sendMail(env: MailEnv, messages: Mail[]) {
	if (!messages.length) return true;
	if (!env.MAIL_WEBHOOK_URL || !env.MAIL_SECRET) {
		console.warn("ยังไม่ได้ตั้งค่าอีเมล ข้ามการส่ง", messages.length, "ฉบับ");
		return false;
	}
	try {
		const res = await fetch(env.MAIL_WEBHOOK_URL, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ secret: env.MAIL_SECRET, messages }),
		});
		// Apps Script ตอบ 200 แม้ส่งไม่สำเร็จ ต้องดูเนื้อหาคำตอบ
		const result = (await res.json()) as { ok?: boolean; sent?: number; error?: string };
		if (!result.ok) console.error("ส่งอีเมลไม่ครบ", result.sent, result.error);
		return result.ok === true;
	} catch (err) {
		console.error("ติดต่อบริการอีเมลไม่ได้", err);
		return false;
	}
}

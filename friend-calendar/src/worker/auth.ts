import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { sendMail } from "./mail";
import { hashPassword, verifyPassword } from "./password";

export type User = { id: number; username: string; display_name: string; role: "admin" | "member" };
export type AppEnv = { Bindings: Env; Variables: { user: User } };

const COOKIE = "session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 วัน
const MAX_FAILS = 5;

async function sha256(text: string) {
	const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
	return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function createSession(c: Context<AppEnv>, userId: number) {
	const token = crypto.randomUUID() + crypto.randomUUID();
	await c.env.DB.batch([
		c.env.DB.prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')"),
		c.env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now', '+30 days'))")
			.bind(await sha256(token), userId),
	]);
	setCookie(c, COOKIE, token, {
		httpOnly: true,
		secure: new URL(c.req.url).protocol === "https:",
		sameSite: "Lax",
		path: "/",
		maxAge: MAX_AGE,
	});
}

export const readJson = async (c: Context) => ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
export const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
export const validPassword = (p: unknown): p is string => typeof p === "string" && p.length >= 8 && p.length <= 100;

// คืน null เมื่อเว้นว่าง, undefined เมื่อรูปแบบผิด
export function parseEmail(value: unknown) {
	const email = text(value);
	if (!email) return null;
	return email.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) ? email : undefined;
}

export const requireLogin = createMiddleware<AppEnv>(async (c, next) => {
	const token = getCookie(c, COOKIE);
	const user = token
		? await c.env.DB.prepare(
				`SELECT u.id, u.username, u.display_name, u.role FROM sessions s
				 JOIN users u ON u.id = s.user_id
				 WHERE s.token_hash = ? AND s.expires_at > datetime('now')`,
			).bind(await sha256(token)).first<User>()
		: null;
	if (!user) return c.json({ error: "กรุณาเข้าสู่ระบบ" }, 401);
	c.set("user", user);
	await next();
});

export const auth = new Hono<AppEnv>();

auth.post("/login", async (c) => {
	const body = await readJson(c);
	const username = text(body.username);
	const password = typeof body.password === "string" ? body.password.slice(0, 100) : "";
	const fail = () => c.json({ error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง หรือบัญชีถูกพักชั่วคราว" }, 401);

	// จองโควตาการลองก่อนตรวจรหัส เพื่อไม่ให้ยิงพร้อมกันหลาย request แล้วหลุดโควตา
	const row = await c.env.DB.prepare(
		`UPDATE users SET
		   failed_logins = CASE WHEN failed_logins + 1 >= ?1 THEN 0 ELSE failed_logins + 1 END,
		   locked_until  = CASE WHEN failed_logins + 1 >= ?1 THEN datetime('now', '+15 minutes') ELSE NULL END
		 WHERE username = ?2 AND (locked_until IS NULL OR locked_until <= datetime('now'))
		 RETURNING id, username, display_name, role, password_hash`,
	).bind(MAX_FAILS, username).first<User & { password_hash: string }>();

	if (!row) {
		await hashPassword(password); // ใช้เวลาใกล้เคียงกัน ไม่ให้เดาได้ว่ามี username นี้ไหม
		return fail();
	}
	if (!(await verifyPassword(password, row.password_hash))) return fail();

	await c.env.DB.prepare("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?").bind(row.id).run();
	await createSession(c, row.id);
	const { id, display_name, role } = row;
	return c.json({ user: { id, username: row.username, display_name, role } });
});

auth.post("/logout", async (c) => {
	const token = getCookie(c, COOKIE);
	if (token) await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
	deleteCookie(c, COOKIE, { path: "/" });
	return c.json({ ok: true });
});

auth.get("/me", requireLogin, (c) => c.json({ user: c.get("user") }));

auth.post("/password", requireLogin, async (c) => {
	const { currentPassword, newPassword } = await readJson(c);
	if (!validPassword(newPassword)) return c.json({ error: "รหัสผ่านใหม่ต้องยาว 8-100 ตัวอักษร" }, 400);

	const { id } = c.get("user");
	const row = await c.env.DB.prepare("SELECT password_hash FROM users WHERE id = ?").bind(id).first<{ password_hash: string }>();
	if (!row || typeof currentPassword !== "string" || !(await verifyPassword(currentPassword, row.password_hash))) {
		return c.json({ error: "รหัสผ่านเดิมไม่ถูกต้อง" }, 400);
	}
	await c.env.DB.batch([
		c.env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(newPassword), id),
		c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id),
	]);
	await createSession(c, id); // เครื่องอื่นหลุดหมด เครื่องนี้ยังใช้ต่อได้
	return c.json({ ok: true });
});

auth.get("/profile", requireLogin, async (c) => {
	const row = await c.env.DB.prepare("SELECT email, notify FROM users WHERE id = ?")
		.bind(c.get("user").id).first<{ email: string | null; notify: number }>();
	return c.json({ email: row?.email ?? "", notify: row?.notify === 1 });
});

auth.post("/profile", requireLogin, async (c) => {
	const body = await readJson(c);
	const email = parseEmail(body.email);
	if (email === undefined) return c.json({ error: "รูปแบบอีเมลไม่ถูกต้อง" }, 400);
	await c.env.DB.prepare("UPDATE users SET email = ?, notify = ? WHERE id = ?")
		.bind(email, body.notify ? 1 : 0, c.get("user").id).run();
	return c.json({ ok: true });
});

// ให้ admin ทดสอบว่าตั้งค่าอีเมลถูกต้อง
auth.post("/test-email", requireLogin, async (c) => {
	const { id, role } = c.get("user");
	if (role !== "admin") return c.json({ error: "สำหรับ admin เท่านั้น" }, 403);
	const row = await c.env.DB.prepare("SELECT email FROM users WHERE id = ?").bind(id).first<{ email: string | null }>();
	if (!row?.email) return c.json({ error: "บันทึกอีเมลของคุณก่อน" }, 400);
	const ok = await sendMail(c.env, [{ to: row.email, subject: "ทดสอบอีเมลจากตารางนัดเพื่อน", body: "ตั้งค่าอีเมลสำเร็จแล้ว" }]);
	return ok ? c.json({ ok }) : c.json({ error: "ส่งไม่สำเร็จ ตรวจ secret และ log ด้วย wrangler tail" }, 502);
});

import { Hono } from "hono";
import { type AppEnv, parseEmail, readJson, requireLogin, text, validPassword } from "./auth";
import { hashPassword } from "./password";

export const admin = new Hono<AppEnv>();

admin.use("*", requireLogin, async (c, next) => {
	if (c.get("user").role !== "admin") return c.json({ error: "สำหรับ admin เท่านั้น" }, 403);
	await next();
});

admin.get("/users", async (c) => {
	const { results } = await c.env.DB.prepare("SELECT id, username, display_name, role, email FROM users ORDER BY id").all();
	return c.json({ users: results });
});

admin.post("/users", async (c) => {
	const body = await readJson(c);
	const username = text(body.username).toLowerCase();
	const displayName = text(body.displayName);
	const role = body.role === "admin" ? "admin" : "member";

	if (!/^[a-z0-9_.-]{3,30}$/.test(username)) return c.json({ error: "username ใช้ a-z 0-9 _ . - ยาว 3-30 ตัว" }, 400);
	if (!displayName || displayName.length > 50) return c.json({ error: "กรุณาใส่ชื่อที่แสดง (ไม่เกิน 50 ตัว)" }, 400);
	if (!validPassword(body.password)) return c.json({ error: "รหัสผ่านต้องยาว 8-100 ตัวอักษร" }, 400);

	const email = parseEmail(body.email);
	if (email === undefined) return c.json({ error: "รูปแบบอีเมลไม่ถูกต้อง" }, 400);

	const result = await c.env.DB.prepare(
		"INSERT INTO users (username, display_name, password_hash, role, email) VALUES (?, ?, ?, ?, ?) ON CONFLICT (username) DO NOTHING",
	).bind(username, displayName, await hashPassword(body.password), role, email).run();
	if (!result.meta.changes) return c.json({ error: "มี username นี้แล้ว" }, 409);
	return c.json({ ok: true }, 201);
});

// ตั้งรหัสใหม่ให้เพื่อนที่ลืมรหัส
admin.post("/users/:id/password", async (c) => {
	const { password } = await readJson(c);
	if (!validPassword(password)) return c.json({ error: "รหัสผ่านต้องยาว 8-100 ตัวอักษร" }, 400);
	const id = Number(c.req.param("id"));
	const result = await c.env.DB.prepare("UPDATE users SET password_hash = ?, failed_logins = 0, locked_until = NULL WHERE id = ?")
		.bind(await hashPassword(password), id).run();
	if (!result.meta.changes) return c.json({ error: "ไม่พบผู้ใช้" }, 404);
	await c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id).run();
	return c.json({ ok: true });
});

admin.post("/users/:id/email", async (c) => {
	const email = parseEmail((await readJson(c)).email);
	if (email === undefined) return c.json({ error: "รูปแบบอีเมลไม่ถูกต้อง" }, 400);
	const result = await c.env.DB.prepare("UPDATE users SET email = ? WHERE id = ?").bind(email, Number(c.req.param("id"))).run();
	if (!result.meta.changes) return c.json({ error: "ไม่พบผู้ใช้" }, 404);
	return c.json({ ok: true });
});

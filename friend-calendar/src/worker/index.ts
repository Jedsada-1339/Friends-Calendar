import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { admin } from "./admin";
import { auth, requireLogin, type AppEnv } from "./auth";
import { events } from "./events";
import { sendReminders } from "./notify";

const app = new Hono<AppEnv>();

app.use("/api/*", csrf());
app.route("/api/auth", auth);
app.route("/api/admin", admin);
app.route("/api/events", events);

// รายชื่อเพื่อน สำหรับเลือกคนเข้านัด
app.get("/api/users", requireLogin, async (c) => {
	const { results } = await c.env.DB.prepare("SELECT id, display_name FROM users ORDER BY display_name").all();
	return c.json({ users: results });
});

export default {
	fetch: app.fetch,
	// ทำงานตามเวลาใน triggers.crons ของ wrangler.json
	scheduled(_controller, env, ctx) {
		ctx.waitUntil(sendReminders(env));
	},
} satisfies ExportedHandler<Env>;

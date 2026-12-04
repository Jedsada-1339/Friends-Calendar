import { api, type User } from "./api";
import { format, toKey } from "./dates";
import { Form } from "./Form";

export function Login({ onLogin }: { onLogin: (user: User) => void }) {
	const today = toKey(new Date());
	return (
		<main className="login">
			<div className="pad">
				<div className="tearoff" aria-label={format(today, { dateStyle: "full" })}>
					<span>{format(today, { weekday: "long" })}</span>
					<strong>{format(today, { day: "numeric" })}</strong>
					<span>{format(today, { month: "long", year: "numeric" })}</span>
				</div>
				<h1>ตารางนัดเพื่อน</h1>
				<Form
					submit="เข้าสู่ระบบ"
					onSubmit={async (values) => {
						const data = await api<{ user: User }>("/auth/login", values);
						onLogin(data.user);
					}}
				>
					<label>username<input name="username" required autoComplete="username" autoCapitalize="none" /></label>
					<label>รหัสผ่าน<input name="password" type="password" required autoComplete="current-password" /></label>
				</Form>
				<p className="hint">ยังไม่มีบัญชีหรือลืมรหัส ทักหา admin ได้เลย</p>
			</div>
		</main>
	);
}

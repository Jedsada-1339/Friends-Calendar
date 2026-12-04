import { useEffect, useState } from "react";
import { Admin } from "./Admin";
import { api, type User } from "./api";
import { Avatar } from "./Avatar";
import { Form } from "./Form";
import { Home } from "./Home";
import { Login } from "./Login";
import { Notifications } from "./Notifications";

type Page = "home" | "settings" | "admin";

export default function App() {
	// undefined = กำลังเช็ก, null = ยังไม่ login
	const [user, setUser] = useState<User | null | undefined>(undefined);
	const [page, setPage] = useState<Page>("home");

	useEffect(() => {
		const loggedOut = () => setUser(null);
		window.addEventListener("logged-out", loggedOut);
		api<{ user: User }>("/auth/me").then((d) => setUser(d.user), loggedOut);
		return () => window.removeEventListener("logged-out", loggedOut);
	}, []);

	if (user === undefined) return <main className="empty">กำลังโหลด...</main>;
	if (!user) return <Login onLogin={(u) => { setPage("home"); setUser(u); }} />;

	const tab = (id: Page, label: string) => (
		<button aria-current={page === id ? "page" : undefined} onClick={() => setPage(id)}>{label}</button>
	);

	return (
		<main>
			<header className="top">
				<h1>ตารางนัดเพื่อน</h1>
				<span className="me">
					<Avatar id={user.id} name={user.display_name} />
					{user.display_name}
				</span>
				<nav>
					{tab("home", "ปฏิทิน")}
					{tab("settings", "ตั้งค่า")}
					{user.role === "admin" && tab("admin", "จัดการบัญชี")}
					<button onClick={() => api("/auth/logout", {}).then(() => setUser(null))}>ออกจากระบบ</button>
				</nav>
			</header>

			{page === "home" && <Home user={user} />}
			{page === "admin" && user.role === "admin" && <Admin />}
			{page === "settings" && (
				<div className="admin">
				<Notifications isAdmin={user.role === "admin"} />
				<section className="panel">
					<h2>เปลี่ยนรหัสผ่าน</h2>
					<Form
						submit="เปลี่ยนรหัสผ่าน"
						onSubmit={async (values) => {
							await api("/auth/password", values);
							return "เปลี่ยนรหัสผ่านแล้ว";
						}}
					>
						<label>รหัสผ่านเดิม<input name="currentPassword" type="password" required autoComplete="current-password" /></label>
						<label>รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)<input name="newPassword" type="password" required minLength={8} autoComplete="new-password" /></label>
					</Form>
				</section>
				</div>
			)}
		</main>
	);
}

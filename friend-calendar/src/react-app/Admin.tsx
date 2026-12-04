import { useCallback, useEffect, useState } from "react";
import { api, type User } from "./api";
import { Form } from "./Form";

type Account = User & { email: string | null };

export function Admin() {
	const [users, setUsers] = useState<Account[]>([]);
	const load = useCallback(() => api<{ users: Account[] }>("/admin/users").then((d) => setUsers(d.users)), []);
	useEffect(() => {
		load().catch(console.error);
	}, [load]);

	return (
		<div className="admin">
			<section className="panel">
				<h2>สร้างบัญชีให้เพื่อน</h2>
				<Form
					submit="สร้างบัญชี"
					onSubmit={async (values) => {
						await api("/admin/users", values);
						await load();
						return `สร้างบัญชี ${values.username} แล้ว`;
					}}
				>
					<label>username<input name="username" required autoComplete="off" /></label>
					<label>ชื่อที่แสดง<input name="displayName" required maxLength={50} /></label>
					<label>อีเมล (ไม่บังคับ)<input name="email" type="email" autoComplete="off" /></label>
					<label>รหัสผ่านเริ่มต้น<input name="password" required minLength={8} autoComplete="off" /></label>
					<label>สิทธิ์
						<select name="role">
							<option value="member">สมาชิก</option>
							<option value="admin">admin</option>
						</select>
					</label>
				</Form>
			</section>
			<section className="panel">
				<h2>ใส่อีเมลให้เพื่อน</h2>
				<Form
					submit="บันทึกอีเมล"
					onSubmit={async ({ id, email }) => {
						await api(`/admin/users/${id}/email`, { email });
						await load();
						return email ? "บันทึกอีเมลแล้ว" : "ลบอีเมลแล้ว";
					}}
				>
					<label>บัญชี
						<select name="id" required>
							{users.map((u) => (
								<option key={u.id} value={u.id}>{u.display_name} ({u.email ?? "ยังไม่มีอีเมล"})</option>
							))}
						</select>
					</label>
					<label>อีเมล (เว้นว่างเพื่อลบ)<input name="email" type="email" autoComplete="off" /></label>
				</Form>
			</section>
			<section className="panel">
				<h2>ตั้งรหัสผ่านใหม่ให้เพื่อน</h2>
				<Form
					submit="ตั้งรหัสใหม่"
					onSubmit={async ({ id, password }) => {
						await api(`/admin/users/${id}/password`, { password });
						return "ตั้งรหัสผ่านใหม่แล้ว";
					}}
				>
					<label>บัญชี
						<select name="id" required>
							{users.map((u) => (
								<option key={u.id} value={u.id}>{u.display_name} ({u.username}, {u.role})</option>
							))}
						</select>
					</label>
					<label>รหัสผ่านใหม่<input name="password" required minLength={8} autoComplete="off" /></label>
				</Form>
			</section>
		</div>
	);
}

import { useEffect, useState } from "react";
import { api } from "./api";
import { Form } from "./Form";

type Profile = { email: string; notify: boolean };

export function Notifications({ isAdmin }: { isAdmin: boolean }) {
	const [profile, setProfile] = useState<Profile | null>(null);
	const [message, setMessage] = useState("");

	useEffect(() => {
		api<Profile>("/auth/profile").then(setProfile, (e: Error) => setMessage(e.message));
	}, []);

	return (
		<section className="panel">
			<h2>แจ้งเตือนทางอีเมล</h2>
			{profile && (
				<Form
					keep
					submit="บันทึกการแจ้งเตือน"
					onSubmit={async (values) => {
						await api("/auth/profile", { email: values.email, notify: values.notify === "on" });
						return "บันทึกแล้ว";
					}}
				>
					<label>อีเมลของคุณ<input name="email" type="email" autoComplete="email" defaultValue={profile.email} /></label>
					<label className="check">
						<input name="notify" type="checkbox" defaultChecked={profile.notify} />
						ส่งอีเมลแจ้งเตือนให้ฉัน
					</label>
				</Form>
			)}
			{isAdmin && (
				<button
					onClick={() => {
						setMessage("กำลังส่ง...");
						api("/auth/test-email", {}).then(() => setMessage("ส่งแล้ว ลองเช็กกล่องอีเมล"), (e: Error) => setMessage(e.message));
					}}
				>
					ส่งอีเมลทดสอบ
				</button>
			)}
			{message && <p className="hint" role="status">{message}</p>}
		</section>
	);
}

import { useEffect, useRef, useState } from "react";
import { api, type CalendarEvent, type Friend, type User } from "./api";
import { Avatar } from "./Avatar";
import { Form } from "./Form";

export function EventForm(props: {
	event: CalendarEvent | null; // null = สร้างใหม่
	defaultDate: string;
	user: User;
	onClose: () => void;
	onSaved: (startDate: string) => void;
}) {
	const { event, user } = props;
	const dialog = useRef<HTMLDialogElement>(null);
	const [friends, setFriends] = useState<Friend[]>([]);
	const [error, setError] = useState("");
	const [start, setStart] = useState(event?.start_date ?? props.defaultDate);
	const ownerId = event?.created_by ?? user.id; // คนสร้างอยู่ในนัดเสมอ
	const invited = new Set(event?.participants.map((p) => p.user_id));

	useEffect(() => {
		if (!dialog.current?.open) dialog.current?.showModal();
		api<{ users: Friend[] }>("/users").then((d) => setFriends(d.users), (e: Error) => setError(e.message));
	}, []);

	return (
		<dialog ref={dialog} onClose={props.onClose} aria-labelledby="form-title">
			<header>
				<h2 id="form-title">{event ? "แก้ไขนัด" : "สร้างนัดใหม่"}</h2>
				<button className="link" onClick={props.onClose}>ปิด</button>
			</header>
			{error && <p className="message error" role="alert">{error}</p>}
			<Form
				submit={event ? "บันทึกการแก้ไข" : "สร้างนัด"}
				onSubmit={async (values, form) => {
					const body = { ...values, participantIds: form.getAll("friend").map(Number) };
					await api(event ? `/events/${event.id}` : "/events", body, event ? "PUT" : "POST");
					props.onSaved(values.startDate);
				}}
			>
				<label>ชื่อนัด<input name="title" required maxLength={100} defaultValue={event?.title} placeholder="หมูกระทะหลังเลิกงาน" /></label>
				<div className="row">
					<label>วันเริ่ม<input name="startDate" type="date" required value={start} onChange={(e) => setStart(e.target.value)} /></label>
					<label>วันจบ<input name="endDate" type="date" min={start} defaultValue={event?.end_date !== event?.start_date ? event?.end_date : ""} /></label>
				</div>
				<p className="hint">นัดวันเดียวไม่ต้องใส่วันจบ</p>
				<label>เวลา<input name="startTime" type="time" defaultValue={event?.start_time ?? ""} /></label>
				<label>สถานที่<input name="location" maxLength={200} defaultValue={event?.location ?? ""} /></label>
				<label>โน้ต<textarea name="note" rows={3} maxLength={2000} defaultValue={event?.note ?? ""} /></label>
				<fieldset>
					<legend>ชวนใครบ้าง</legend>
					{friends.filter((f) => f.id !== ownerId).map((f) => (
						<label key={f.id} className="friend">
							<input type="checkbox" name="friend" value={f.id} defaultChecked={invited.has(f.id)} />
							<Avatar id={f.id} name={f.display_name} />
							{f.display_name}
						</label>
					))}
				</fieldset>
			</Form>
		</dialog>
	);
}

import { useState } from "react";
import { api, STATUS_LABEL, type CalendarEvent, type User } from "./api";
import { Avatar } from "./Avatar";
import { format, tone } from "./dates";

const CHOICES = ["yes", "maybe", "no"] as const;

export function EventCard(props: { event: CalendarEvent; user: User; onChanged: () => Promise<void>; onEdit: () => void }) {
	const { event, user } = props;
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const mine = event.participants.find((p) => p.user_id === user.id);
	const canEdit = event.created_by === user.id || user.role === "admin";
	const multiDay = event.end_date !== event.start_date;
	const going = event.participants.filter((p) => p.status === "yes").length;

	async function run(action: () => Promise<unknown>) {
		setBusy(true);
		setError("");
		try {
			await action();
			await props.onChanged();
		} catch (err) {
			setError((err as Error).message);
		} finally {
			setBusy(false);
		}
	}

	return (
		<article className="event">
			<div className={`stub ${tone(event.id)}`}>
				<strong>{format(event.start_date, { day: "numeric" })}</strong>
				<span>{format(event.start_date, { month: "short" })}</span>
			</div>
			<div className="body">
				<h3>{event.title}</h3>
				{multiDay && (
					<p className="when">
						{format(event.start_date, { day: "numeric", month: "short" })} ถึง {format(event.end_date, { day: "numeric", month: "short" })}
					</p>
				)}
				{event.start_time && <p className="when">เวลา {event.start_time} น.</p>}
				{event.location && <p>📍 {event.location}</p>}
				{event.note && <p className="note">{event.note}</p>}

				<p className="count">ไป {going} จาก {event.participants.length} คน</p>
				<ul className="people">
					{event.participants.map((p) => (
						<li key={p.user_id}>
							<Avatar id={p.user_id} name={p.display_name} status={p.status} />
							<span>{p.display_name}</span>
							<span className="sr-only">{STATUS_LABEL[p.status]}</span>
						</li>
					))}
				</ul>

				{mine && (
					<div className="rsvp" role="group" aria-label="คำตอบของคุณ">
						{CHOICES.map((s) => (
							<button
								key={s}
								className={s}
								disabled={busy}
								aria-pressed={mine.status === s}
								onClick={() => run(() => api(`/events/${event.id}/rsvp`, { status: s }))}
							>
								{STATUS_LABEL[s]}
							</button>
						))}
					</div>
				)}
				{canEdit && (
					<div className="owner">
						<button className="link" disabled={busy} onClick={props.onEdit}>แก้ไขนัด</button>
						<button
							className="link danger"
							disabled={busy}
							onClick={() => {
								if (confirm(`ลบนัด "${event.title}" ใช่ไหม`)) run(() => api(`/events/${event.id}`, undefined, "DELETE"));
							}}
						>
							ลบนัด
						</button>
					</div>
				)}
				{error && <p className="message error" role="alert">{error}</p>}
			</div>
		</article>
	);
}

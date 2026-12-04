import { useCallback, useEffect, useRef, useState } from "react";
import { api, type CalendarEvent, type User } from "./api";
import { Calendar } from "./Calendar";
import { format, monthKey, toKey, fromKey } from "./dates";
import { EventCard } from "./EventCard";
import { EventForm } from "./EventForm";

export function Home({ user }: { user: User }) {
	const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
	const [events, setEvents] = useState<CalendarEvent[]>([]);
	const [state, setState] = useState<"loading" | "ready" | "error">("loading");
	const [selected, setSelected] = useState<string | null>(null);
	const [editing, setEditing] = useState<CalendarEvent | "new" | null>(null);
	const latest = useRef(0);

	const key = monthKey(month);
	const load = useCallback(async () => {
		const request = ++latest.current;
		try {
			const data = await api<{ events: CalendarEvent[] }>(`/events?month=${key}`);
			if (request !== latest.current) return; // กดเปลี่ยนเดือนเร็วๆ ใช้เฉพาะคำตอบล่าสุด
			setEvents(data.events);
			setState("ready");
		} catch {
			if (request === latest.current) setState("error");
		}
	}, [key]);

	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect -- setState เกิดหลัง await ใน load
		load();
	}, [load]);

	function go(date: Date) {
		const next = new Date(date.getFullYear(), date.getMonth(), 1);
		setSelected(null);
		if (monthKey(next) === key) return;
		setEvents([]);
		setState("loading");
		setMonth(next);
	}
	const shift = (n: number) => go(new Date(month.getFullYear(), month.getMonth() + n, 1));

	const shown = selected ? events.filter((e) => e.start_date <= selected && selected <= e.end_date) : events;
	const today = toKey(new Date());
	const defaultDate = selected ?? (monthKey(new Date()) === key ? today : `${key}-01`);

	return (
		<div className="home">
			<section className="board">
				<div className="monthbar">
					<h2>{format(`${key}-01`, { month: "long", year: "numeric" })}</h2>
					<button onClick={() => shift(-1)} aria-label="เดือนก่อน">‹</button>
					<button onClick={() => go(new Date())}>วันนี้</button>
					<button onClick={() => shift(1)} aria-label="เดือนถัดไป">›</button>
				</div>
				<Calendar month={month} events={events} selected={selected} onSelect={setSelected} />
			</section>

			<section className="agenda" aria-live="polite">
				<div className="agendabar">
					<h2>{selected ? format(selected, { weekday: "long", day: "numeric", month: "long" }) : "นัดเดือนนี้"}</h2>
					{selected && <button className="link" onClick={() => setSelected(null)}>ดูทั้งเดือน</button>}
				</div>
				<button className="primary" onClick={() => setEditing("new")}>+ สร้างนัด</button>
				{state === "loading" && <p className="empty">กำลังโหลดนัด...</p>}
				{state === "error" && (
					<p className="empty">โหลดนัดไม่สำเร็จ <button className="link" onClick={load}>ลองใหม่</button></p>
				)}
				{state === "ready" && shown.length === 0 && (
					<p className="empty">{selected ? "วันนี้ยังว่าง" : "เดือนนี้ยังไม่มีนัด"} ชวนเพื่อนไปไหนกันดี</p>
				)}
				{shown.map((e) => (
					<EventCard key={e.id} event={e} user={user} onChanged={load} onEdit={() => setEditing(e)} />
				))}
			</section>

			{editing && (
				<EventForm
					event={editing === "new" ? null : editing}
					defaultDate={defaultDate}
					user={user}
					onClose={() => setEditing(null)}
					onSaved={(startDate) => {
						setEditing(null);
						if (startDate.slice(0, 7) === key) load();
						else go(fromKey(startDate)); // พาไปเดือนของนัดที่เพิ่งบันทึก
					}}
				/>
			)}
		</div>
	);
}

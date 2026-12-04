import type { CalendarEvent } from "./api";
import { format, fromKey, monthCells, tone, toKey } from "./dates";

const WEEKDAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

export function Calendar(props: { month: Date; events: CalendarEvent[]; selected: string | null; onSelect: (day: string | null) => void }) {
	const today = toKey(new Date());
	return (
		<div className="calendar">
			{WEEKDAYS.map((d) => <div key={d} className="weekday">{d}</div>)}
			{monthCells(props.month).map((day, i) => {
				if (!day) return <div key={`blank-${i}`} />;
				const list = props.events.filter((e) => e.start_date <= day && day <= e.end_date);
				const classes = ["day", day === today && "today", day === props.selected && "selected"].filter(Boolean).join(" ");
				return (
					<button
						key={day}
						className={classes}
						aria-pressed={day === props.selected}
						aria-label={`${format(day, { day: "numeric", month: "long" })} มี ${list.length} นัด`}
						onClick={() => props.onSelect(day === props.selected ? null : day)}
					>
						<span className="num">{fromKey(day).getDate()}</span>
						{list.slice(0, 3).map((e) => (
							<span
								key={e.id}
								className={`chip ${tone(e.id)}${e.start_date < day ? " from-prev" : ""}${e.end_date > day ? " to-next" : ""}`}
							>
								{e.title}
							</span>
						))}
						{list.length > 3 && <span className="more">+{list.length - 3}</span>}
					</button>
				);
			})}
		</div>
	);
}

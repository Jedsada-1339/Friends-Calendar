import type { Status } from "./api";
import { tone } from "./dates";

const MARK: Record<Status, string> = { yes: "✓", maybe: "?", no: "✕", pending: "…" };

export function Avatar({ id, name, status }: { id: number; name: string; status?: Status }) {
	// ข้ามสระนำหน้า เช่น "เมย์" ใช้ "ม"
	const initial = Array.from(name.replace(/^[เแโใไ]/, ""))[0]?.toUpperCase();
	return (
		<span className={`avatar ${tone(id)} ${status ?? ""}`} aria-hidden="true">
			{initial}
			{status && <i>{MARK[status]}</i>}
		</span>
	);
}

export type User = { id: number; username: string; display_name: string; role: "admin" | "member" };
export type Friend = Pick<User, "id" | "display_name">;
export type Status = "pending" | "yes" | "no" | "maybe";
export const STATUS_LABEL: Record<Status, string> = { yes: "ไป", maybe: "ยังไม่แน่", no: "ไม่ไป", pending: "ยังไม่ตอบ" };
export type Participant = { user_id: number; display_name: string; status: Status };
export type CalendarEvent = {
	id: number;
	title: string;
	start_date: string;
	end_date: string;
	start_time: string | null;
	location: string | null;
	note: string | null;
	created_by: number;
	participants: Participant[];
};

export async function api<T = unknown>(path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
	const res = await fetch(`/api${path}`, {
		method,
		headers: body === undefined ? undefined : { "Content-Type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	const data = (await res.json().catch(() => ({}))) as { error?: string };
	// session หมดอายุ: บอก App ให้กลับไปหน้า login
	if (res.status === 401 && path !== "/auth/login") window.dispatchEvent(new Event("logged-out"));
	if (!res.ok) throw new Error(data.error ?? `ทำรายการไม่สำเร็จ (${res.status}) ลองใหม่อีกครั้ง`);
	return data as T;
}

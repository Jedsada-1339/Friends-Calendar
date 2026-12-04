import { type FormEvent, type ReactNode, useState } from "react";

// ฟอร์มกลาง: กันกดซ้ำ และแสดงข้อความสำเร็จ/ผิดพลาด
export function Form(props: {
	submit: string;
	onSubmit: (values: Record<string, string>, form: FormData) => Promise<string | void>;
	children: ReactNode;
	keep?: boolean; // ไม่ล้างช่องหลังบันทึกสำเร็จ
}) {
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState({ text: "", error: false });

	async function handle(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = e.currentTarget;
		const data = new FormData(form);
		setBusy(true);
		setMessage({ text: "", error: false });
		try {
			const done = await props.onSubmit(Object.fromEntries(data) as Record<string, string>, data);
			if (done) {
				setMessage({ text: done, error: false });
				if (!props.keep) form.reset();
			}
		} catch (err) {
			setMessage({ text: (err as Error).message, error: true });
		} finally {
			setBusy(false);
		}
	}

	return (
		<form onSubmit={handle}>
			{props.children}
			<button className="primary" disabled={busy}>{busy ? "รอสักครู่..." : props.submit}</button>
			{message.text && <p className={`message ${message.error ? "error" : "ok"}`} role="status">{message.text}</p>}
		</form>
	);
}

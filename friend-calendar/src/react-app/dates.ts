// วันที่ทั้งแอปเก็บเป็นข้อความ YYYY-MM-DD ตามเวลาเครื่องผู้ใช้ (ไม่แปลงเป็น UTC)
const pad = (n: number) => String(n).padStart(2, "0");
export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (key: string) => new Date(`${key}T00:00:00`);
export const monthKey = (d: Date) => toKey(d).slice(0, 7);
export const format = (key: string, options: Intl.DateTimeFormatOptions) => fromKey(key).toLocaleDateString("th-TH", options);

// ช่องในตารางเดือน เริ่มวันอาทิตย์ (null = ช่องว่าง)
export function monthCells(month: Date): (string | null)[] {
	const year = month.getFullYear();
	const m = month.getMonth();
	const blanks = new Date(year, m, 1).getDay();
	const days = new Date(year, m + 1, 0).getDate();
	const cells: (string | null)[] = Array(blanks).fill(null);
	for (let day = 1; day <= days; day++) cells.push(toKey(new Date(year, m, day)));
	while (cells.length % 7) cells.push(null);
	return cells;
}

// สีป้ายประจำนัด/ประจำเพื่อน
export const tone = (id: number) => `tone-${id % 6}`;

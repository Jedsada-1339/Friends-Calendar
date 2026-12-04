// hash รหัสผ่านด้วย PBKDF2 (ใช้ทั้งใน Worker และ scripts/create-admin.mjs)
// 100,000 คือค่าสูงสุดที่ Cloudflare Workers รองรับ
const ITERATIONS = 100_000;

const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromB64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
	const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
	const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
	return new Uint8Array(bits);
}

export async function hashPassword(password: string) {
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const hash = await derive(password, salt, ITERATIONS);
	return `pbkdf2:${ITERATIONS}:${toB64(salt)}:${toB64(hash)}`;
}

export async function verifyPassword(password: string, stored: string) {
	const [, iterations, salt, hash] = stored.split(":");
	const expected = fromB64(hash);
	const actual = await derive(password, fromB64(salt), Number(iterations));
	let diff = actual.length ^ expected.length;
	for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
	return diff === 0;
}

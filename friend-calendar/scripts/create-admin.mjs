// สร้าง admin คนแรก
//   node scripts/create-admin.mjs <username>            (ฐานข้อมูลในเครื่อง)
//   node scripts/create-admin.mjs <username> --remote   (ฐานข้อมูลจริง)
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { hashPassword } from "../src/worker/password.ts";

const username = process.argv[2]?.toLowerCase();
const target = process.argv.includes("--remote") ? "--remote" : "--local";

if (!username || !/^[a-z0-9_.-]{3,30}$/.test(username)) {
	console.error("ใช้: node scripts/create-admin.mjs <username> [--remote]  (a-z 0-9 _ . - ยาว 3-30 ตัว)");
	process.exit(1);
}

const password = randomBytes(12).toString("base64url");
const file = "create-admin.tmp.sql";
writeFileSync(
	file,
	`INSERT INTO users (username, display_name, password_hash, role)
	 VALUES ('${username}', '${username}', '${await hashPassword(password)}', 'admin');`,
);

try {
	execSync(`npx wrangler d1 execute friend-calendar ${target} --yes --file ${file}`, { stdio: "inherit" });
	console.log(`\nสร้าง admin สำเร็จ\n  username: ${username}\n  password: ${password}\nจดรหัสไว้ แล้วเปลี่ยนในหน้าเว็บได้`);
} catch {
	console.error("\nสร้างไม่สำเร็จ (ดู error ด้านบน)");
	process.exitCode = 1;
} finally {
	rmSync(file, { force: true });
}

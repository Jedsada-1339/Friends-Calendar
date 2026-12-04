-- อีเมลและการแจ้งเตือน
ALTER TABLE users ADD COLUMN email TEXT;
ALTER TABLE users ADD COLUMN notify INTEGER NOT NULL DEFAULT 1;
-- วันเริ่มนัดที่ส่งเตือนล่วงหน้าไปแล้ว (เลื่อนวันนัดแล้วจะเตือนใหม่)
ALTER TABLE events ADD COLUMN reminded_for TEXT;

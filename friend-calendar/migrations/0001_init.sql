-- ผู้ใช้ (admin เป็นคนสร้างบัญชี)
CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name  TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- การ login ที่ยังไม่หมดอายุ
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

-- นัด (นัดวันเดียว: start_date = end_date)
CREATE TABLE events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  start_date TEXT NOT NULL CHECK (date(start_date) IS start_date),
  end_date   TEXT NOT NULL CHECK (date(end_date) IS end_date),
  start_time TEXT CHECK (start_time IS NULL OR strftime('%H:%M', start_time) IS start_time),
  location   TEXT,
  note       TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (end_date >= start_date)
);

-- ใครอยู่ในนัดไหน และตอบว่าอะไร
CREATE TABLE event_participants (
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status   TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'yes', 'no', 'maybe')),
  PRIMARY KEY (event_id, user_id)
);

CREATE INDEX idx_events_dates ON events (start_date, end_date);
CREATE INDEX idx_participants_user ON event_participants (user_id);
CREATE INDEX idx_sessions_user ON sessions (user_id);
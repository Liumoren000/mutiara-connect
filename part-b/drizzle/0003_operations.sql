ALTER TABLE events ADD COLUMN rehearsal INTEGER NOT NULL DEFAULT 0 CHECK(rehearsal IN (0,1));
--> statement-breakpoint
CREATE TABLE member_controls (
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  paused INTEGER NOT NULL DEFAULT 0 CHECK(paused IN (0,1)),
  verified INTEGER,
  recovery TEXT,
  challenge TEXT,
  expires INTEGER
);
--> statement-breakpoint
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY,
  actor TEXT NOT NULL REFERENCES members(id),
  action TEXT NOT NULL,
  subject TEXT NOT NULL,
  at INTEGER NOT NULL
);

CREATE TABLE accounts (
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  salt TEXT NOT NULL,
  verifier TEXT NOT NULL,
  iterations INTEGER NOT NULL,
  changed INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE login_limits (
  bucket TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX login_expiry ON login_limits(expires);

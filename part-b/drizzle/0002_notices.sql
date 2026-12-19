CREATE TABLE notices (
  id TEXT PRIMARY KEY,
  zone TEXT NOT NULL,
  type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK(severity IN ('Low','Moderate','High')),
  title TEXT NOT NULL,
  start TEXT NOT NULL,
  end TEXT NOT NULL CHECK(end >= start),
  hours TEXT NOT NULL,
  summary TEXT NOT NULL,
  details TEXT NOT NULL,
  access TEXT NOT NULL,
  pedestrian TEXT NOT NULL,
  diversion TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('Draft','Published')),
  updated INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE INDEX notices_state ON notices(state,updated);

CREATE TABLE members (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('Participant','Organizer','Reviewer')),
  joined INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE sessions (
  digest TEXT PRIMARY KEY,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL,
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX sessions_seen ON sessions(seen);
--> statement-breakpoint
CREATE TABLE events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  venue TEXT NOT NULL,
  zone TEXT NOT NULL,
  starts TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 5000),
  description TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('Draft','Open','Closed')),
  version INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE registrations (
  pass TEXT PRIMARY KEY,
  event TEXT NOT NULL REFERENCES events(id),
  member TEXT NOT NULL REFERENCES members(id),
  registered INTEGER NOT NULL,
  attended INTEGER,
  checked_by TEXT REFERENCES members(id),
  UNIQUE(event,member)
);
--> statement-breakpoint
CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  event TEXT NOT NULL REFERENCES events(id),
  title TEXT NOT NULL,
  assignee TEXT NOT NULL,
  due TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('To do','In progress','Done'))
);
--> statement-breakpoint
CREATE INDEX tasks_event ON tasks(event);
--> statement-breakpoint
CREATE TABLE reviews (
  event TEXT NOT NULL REFERENCES events(id),
  member TEXT NOT NULL REFERENCES members(id),
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  note TEXT NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY(event,member)
);
--> statement-breakpoint
CREATE TABLE concerns (
  id TEXT PRIMARY KEY,
  member TEXT NOT NULL REFERENCES members(id),
  zone TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  concern TEXT NOT NULL REFERENCES concerns(id),
  author TEXT NOT NULL REFERENCES members(id),
  stage INTEGER CHECK(stage BETWEEN 0 AND 3),
  note TEXT NOT NULL,
  posted INTEGER NOT NULL,
  UNIQUE(concern,stage)
);
--> statement-breakpoint
CREATE TABLE installation (id TEXT PRIMARY KEY);

-- botLane client portal, phase 1 schema.
-- Every client-owned row carries org_id; every query filters on the signed-in person's org.
-- Times are ISO 8601 UTC text (e.g. 2026-11-30T09:41:00.000Z).

CREATE TABLE orgs (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  vertical    TEXT NOT NULL CHECK (vertical IN ('manufacturing', 'real_estate', 'clinics', 'other')),
  timezone    TEXT NOT NULL DEFAULT 'America/Denver',   -- IANA zone used for "today" and greetings
  is_demo     INTEGER NOT NULL DEFAULT 0,               -- 1 = every screen shows the Demo badge
  team_note   TEXT,                                     -- "From your botLane team", written by botLane
  next_checkin TEXT,                                    -- ISO time of the next check-in, optional
  created_at  TEXT NOT NULL
);

CREATE TABLE users (
  id          TEXT PRIMARY KEY,
  email       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name        TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE TABLE memberships (
  org_id      TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('owner', 'member', 'viewer')),
  created_at  TEXT NOT NULL,
  PRIMARY KEY (org_id, user_id)
);

-- Signed-in sessions. Only a SHA-256 hash of the cookie value is stored.
CREATE TABLE sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id      TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

-- One-time email sign-in links. Single use, short-lived, hash only.
CREATE TABLE login_tokens (
  token_hash  TEXT PRIMARY KEY,
  email       TEXT NOT NULL COLLATE NOCASE,
  expires_at  TEXT NOT NULL,
  used_at     TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX login_tokens_email ON login_tokens(email, created_at);

-- Keys automations use to post events. Only a SHA-256 hash is stored; the key is shown once.
CREATE TABLE api_keys (
  id          TEXT PRIMARY KEY,
  org_id      TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  key_hash    TEXT NOT NULL UNIQUE,
  label       TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  revoked_at  TEXT
);

CREATE TABLE automations (
  id          TEXT PRIMARY KEY,
  org_id      TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  slug        TEXT NOT NULL,
  name        TEXT NOT NULL,
  area        TEXT CHECK (area IN ('customer_acquisition', 'ai_front_office', 'business_operations',
                                   'financial_administration', 'customer_experience', 'business_intelligence')),
  status      TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'paused')),
  last_event_at TEXT,
  created_at  TEXT NOT NULL,
  UNIQUE (org_id, slug)
);

CREATE TABLE events (
  id            TEXT PRIMARY KEY,
  org_id        TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  automation_id TEXT NOT NULL REFERENCES automations(id) ON DELETE CASCADE,
  type          TEXT NOT NULL,           -- e.g. enquiry.received, reply.sent, followup.sent, run.failed
  subject_id    TEXT,                    -- ties related events together (an enquiry and its first reply)
  summary       TEXT NOT NULL,           -- one plain-language line, written by the automation
  ref_url       TEXT,                    -- link back to the record in the system that holds it
  occurred_at   TEXT NOT NULL,
  received_at   TEXT NOT NULL,
  idempotency_key TEXT,
  UNIQUE (org_id, idempotency_key)
);
CREATE INDEX events_org_time ON events(org_id, occurred_at);
CREATE INDEX events_org_type_time ON events(org_id, type, occurred_at);

-- Things waiting on the client. Opened by approval.requested, closed by approval.resolved.
CREATE TABLE approvals (
  id            TEXT PRIMARY KEY,
  org_id        TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  automation_id TEXT NOT NULL REFERENCES automations(id) ON DELETE CASCADE,
  subject_id    TEXT NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('quote', 'invoice', 'handoff', 'other')),
  title         TEXT NOT NULL,
  detail        TEXT,
  ref_url       TEXT,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at    TEXT NOT NULL,
  resolved_at   TEXT,
  UNIQUE (org_id, subject_id)
);
CREATE INDEX approvals_open ON approvals(org_id, status, created_at);

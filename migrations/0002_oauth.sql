-- Google and Microsoft sign-in. Each row links one provider identity to one portal user.
-- A user can have several rows (Google and Microsoft), never the reverse. Times are ISO 8601 UTC text.
CREATE TABLE oauth_accounts (
  provider          TEXT NOT NULL CHECK (provider IN ('google', 'microsoft')),
  provider_user_id  TEXT NOT NULL,     -- Google "sub"; Microsoft "tid:oid"
  user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email_at_link     TEXT NOT NULL,     -- verified email when first linked, for the audit trail
  created_at        TEXT NOT NULL,
  last_used_at      TEXT,
  PRIMARY KEY (provider, provider_user_id)
);
CREATE INDEX oauth_accounts_user ON oauth_accounts(user_id);

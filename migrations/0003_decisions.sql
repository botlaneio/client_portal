-- Approve and reject from the dashboard. A decided approval is resolved with a decision and who made it.
-- An approval resolved by its automation (approval.resolved) keeps decision NULL: it was settled elsewhere.
ALTER TABLE approvals ADD COLUMN decision TEXT CHECK (decision IN ('approved', 'rejected'));
ALTER TABLE approvals ADD COLUMN decided_by TEXT REFERENCES users(id) ON DELETE SET NULL;
-- Automations poll GET /api/decisions for decisions made since a time.
CREATE INDEX approvals_decided ON approvals(org_id, resolved_at) WHERE decision IS NOT NULL;

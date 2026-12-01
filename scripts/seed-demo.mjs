// Writes SQL for a labelled demo client (org, demo user, API key and six weeks of activity) to stdout.
// Usage: npm run db:seed:local   (local only; never run against the live database)
import { createHash, randomUUID } from "node:crypto";
import { demoDataSql } from "./demo-data.mjs";

const now = Date.now();
const ago = (min) => new Date(now - min * 60000).toISOString();
const q = (v) => (v === null || v === undefined ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
const sha = (s) => createHash("sha256").update(s).digest("hex");

const ORG = "demo-northfield";
const USER = "demo-user-priya";
export const DEMO_KEY = "demo_local_key_not_for_production";

const out = [];
out.push(`DELETE FROM orgs WHERE id = ${q(ORG)};`);
out.push(`DELETE FROM users WHERE id = ${q(USER)};`);
out.push(
  `INSERT INTO orgs (id, name, vertical, timezone, is_demo, team_note, next_checkin, created_at) VALUES (${q(ORG)}, 'Northfield Fabrication', 'manufacturing', 'America/Denver', 1, ${q(
    "Six RFQs last week asked about lead times. We suggest adding live lead times to quote drafts so you approve fewer edits.",
  )}, ${q(new Date(now + 3 * 864e5).toISOString())}, ${q(ago(60 * 24 * 30))});`,
);
out.push(`INSERT INTO users (id, email, name, created_at) VALUES (${q(USER)}, 'demo@botlane.io', 'Priya Shah', ${q(ago(60 * 24 * 30))});`);
out.push(`INSERT INTO memberships (org_id, user_id, role, created_at) VALUES (${q(ORG)}, ${q(USER)}, 'owner', ${q(ago(60 * 24 * 30))});`);
out.push(`INSERT INTO api_keys (id, org_id, key_hash, label, created_at) VALUES (${q(randomUUID())}, ${q(ORG)}, ${q(sha(DEMO_KEY))}, 'Local demo key', ${q(ago(60))});`);

// Activity, approvals and automations come from the shared demo data, the same as `npm run db:demo:remote`.
out.push(...demoDataSql(now).statements);

console.log(out.join("\n"));

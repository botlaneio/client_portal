// Writes SQL for a labelled demo client to stdout. Times are relative to now, so Today always has data.
// Usage: npm run db:seed:local   (local only; never run against the live database)
import { createHash, randomUUID } from "node:crypto";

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

const automations = [
  ["intake", "Website and WhatsApp enquiry intake", "ai_front_office"],
  ["quote-follow-up", "Quote follow-up sequence", "customer_acquisition"],
  ["rfq-to-quote", "RFQ to draft quote", "business_operations"],
  ["invoice-matching", "Supplier invoice matching", "financial_administration"],
  ["production-summary", "Morning production summary", "business_operations"],
];
const autoId = {};
for (const [slug, name, area] of automations) {
  autoId[slug] = randomUUID();
  out.push(`INSERT INTO automations (id, org_id, slug, name, area, created_at, last_event_at) VALUES (${q(autoId[slug])}, ${q(ORG)}, ${q(slug)}, ${q(name)}, ${q(area)}, ${q(ago(60 * 24 * 30))}, ${q(ago(5))});`);
}

const events = [];
const ev = (slug, type, minAgo, summary, subject = null) => events.push({ slug, type, at: ago(minAgo), summary, subject });

// Today: a few enquiries, each answered within minutes.
const todays = [
  ["Orbit Plastics", 12, 3], ["Hallam Engineering", 95, 4], ["Kestrel Tools", 140, 6], ["Delta Castings", 170, 2],
];
for (const [co, at, reply] of todays) {
  const s = `enq-${co.toLowerCase().replace(/\s+/g, "-")}-${at}`;
  ev("intake", "enquiry.received", at, `${co} enquiry received from the website and logged in the CRM`, s);
  ev("intake", "reply.sent", at - reply, `First reply sent to ${co}`, s);
}
ev("quote-follow-up", "followup.sent", 40, "Day 3 follow-up sent on quote Q-1031");
ev("quote-follow-up", "followup.sent", 41, "Day 7 follow-up sent on quote Q-1019");
ev("invoice-matching", "run.completed", 75, "14 supplier invoices read and matched to POs, 1 held");
ev("rfq-to-quote", "run.completed", 92, "Quote Q-1042 drafted from Hallam Engineering's RFQ email");
ev("production-summary", "run.completed", 160, "Morning production summary sent to the floor team");

// The past week, so the median first reply has enough data.
for (let d = 1; d <= 6; d++) {
  for (let k = 0; k < 3; k++) {
    const s = `enq-past-${d}-${k}`;
    const at = d * 1440 + k * 90;
    ev("intake", "enquiry.received", at, "Website enquiry received and logged in the CRM", s);
    ev("intake", "reply.sent", at - (3 + ((d + k) % 5)), "First reply sent", s);
  }
}

for (const e of events) {
  out.push(
    `INSERT INTO events (id, org_id, automation_id, type, subject_id, summary, ref_url, occurred_at, received_at) VALUES (${q(randomUUID())}, ${q(ORG)}, ${q(autoId[e.slug])}, ${q(e.type)}, ${q(e.subject)}, ${q(e.summary)}, NULL, ${q(e.at)}, ${q(e.at)});`,
  );
}

const approvals = [
  ["rfq-to-quote", "quote-Q-1042", "quote", "Approve quote Q-1042 for Hallam Engineering", "200 steel mounting brackets, $4,860. Drafted from their RFQ. Margin check passed.", 92],
  ["invoice-matching", "invoice-INV-3318", "invoice", "Invoice INV-3318 doesn't match its PO", "Billed 520 kg, ordered 500 kg. Held before payment.", 75],
  ["intake", "handoff-kestrel", "handoff", "Kestrel Tools wants a person", "Custom alloy enquiry on WhatsApp. Specs collected and attached.", 134],
];
for (const [slug, subject, kind, title, detail, at] of approvals) {
  out.push(
    `INSERT INTO approvals (id, org_id, automation_id, subject_id, kind, title, detail, ref_url, status, created_at) VALUES (${q(randomUUID())}, ${q(ORG)}, ${q(autoId[slug])}, ${q(subject)}, ${q(kind)}, ${q(title)}, ${q(detail)}, 'https://ops.botlane.io/', 'open', ${q(ago(at))});`,
  );
}

console.log(out.join("\n"));

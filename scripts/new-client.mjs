// Prints the SQL that adds a real client: the org, its owner, and an API key for its automations.
// The key is printed once and only its hash is stored. Run the SQL with:
//   node scripts/new-client.mjs --name "Acme Ltd" --vertical manufacturing --tz America/Chicago \
//        --owner-email jo@acme.com --owner-name "Jo Smith" > /tmp/acme.sql
//   npx wrangler d1 execute DB --remote --file=/tmp/acme.sql
import { createHash, randomBytes, randomUUID } from "node:crypto";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, v, i, all) => (v.startsWith("--") ? [...acc, [v.slice(2), all[i + 1]]] : acc), []),
);
for (const k of ["name", "vertical", "tz", "owner-email", "owner-name"]) {
  if (!args[k]) {
    console.error(`missing --${k}`);
    process.exit(1);
  }
}
if (!["manufacturing", "real_estate", "clinics", "other"].includes(args.vertical)) {
  console.error("--vertical must be manufacturing, real_estate, clinics or other");
  process.exit(1);
}
try {
  new Intl.DateTimeFormat("en", { timeZone: args.tz });
} catch {
  console.error(`--tz ${args.tz} is not an IANA time zone`);
  process.exit(1);
}

const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
const now = new Date().toISOString();
const org = randomUUID();
const user = randomUUID();
const key = `blk_${randomBytes(32).toString("base64url")}`;

console.log(`INSERT INTO orgs (id, name, vertical, timezone, created_at) VALUES (${q(org)}, ${q(args.name)}, ${q(args.vertical)}, ${q(args.tz)}, ${q(now)});`);
console.log(
  `INSERT INTO users (id, email, name, created_at) VALUES (${q(user)}, ${q(args["owner-email"].toLowerCase())}, ${q(args["owner-name"])}, ${q(now)}) ON CONFLICT (email) DO NOTHING;`,
);
console.log(
  `INSERT INTO memberships (org_id, user_id, role, created_at) SELECT ${q(org)}, id, 'owner', ${q(now)} FROM users WHERE email = ${q(args["owner-email"].toLowerCase())};`,
);
console.log(
  `INSERT INTO api_keys (id, org_id, key_hash, label, created_at) VALUES (${q(randomUUID())}, ${q(org)}, ${q(createHash("sha256").update(key).digest("hex"))}, 'Automations', ${q(now)});`,
);
console.error(`\nOrg id: ${org}\nAPI key for this client's automations (shown once, store it in their automation tool's secrets):\n${key}\n`);

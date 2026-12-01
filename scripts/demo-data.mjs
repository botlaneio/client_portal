// Six weeks of believable activity for the labelled demo client (Northfield Fabrication), relative to now,
// so Today, Automations and Reports always have something to show. Returns SQL statements.
// Replaces only the org's automations, events and approvals; the org, its people and their sign-ins are kept.
import { randomUUID } from "node:crypto";

export const DEMO_ORG = "demo-northfield";
const TZ = "America/Denver";
const DAYS = 42;

const q = (v) => (v === null || v === undefined ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);

function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const localDay = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
const localHourMin = (ms) => {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms));
  return Number(p.find((x) => x.type === "hour").value) * 60 + Number(p.find((x) => x.type === "minute").value);
};
/** UTC milliseconds for a local wall-clock time on a YYYY-MM-DD day in the demo time zone. */
function at(day, hour, minute = 0) {
  let guess = Date.parse(`${day}T00:00:00Z`) + (hour * 60 + minute + 7 * 60) * 6e4;
  for (let i = 0; i < 2; i++) {
    const diff = hour * 60 + minute - localHourMin(guess);
    guess += (((diff + 720) % 1440) - 720) * 6e4;
  }
  return guess;
}

const COMPANIES = [
  "Orbit Plastics", "Hallam Engineering", "Kestrel Tools", "Delta Castings", "Ridgeway Pumps", "Summit HVAC", "Cobalt Robotics",
  "Pioneer Fasteners", "Granite Ag Equipment", "Bluewater Marine", "Ironwood Furniture", "Vector Aerospace", "Maple Ridge Dairy",
  "Copperline Electric", "Sawtooth Trailers", "Lakeshore Medical Devices", "Front Range Brewing", "Northstar Solar",
];
const PARTS = [
  ["steel mounting brackets", 18, 28], ["laser-cut gussets", 6, 11], ["stainless enclosures", 140, 220], ["machined shafts", 38, 64],
  ["welded base frames", 310, 480], ["aluminium panels", 22, 39], ["powder-coated guards", 45, 80],
];

export function demoDataSql(now = Date.now()) {
  const r = rng(20261130);
  const pick = (list) => list[Math.floor(r() * list.length)];
  const between = (a, b) => a + Math.floor(r() * (b - a + 1));

  const automations = [
    ["intake", "Website and WhatsApp enquiry intake", "ai_front_office", "running"],
    ["quote-follow-up", "Quote follow-up sequence", "customer_acquisition", "running"],
    ["rfq-to-quote", "RFQ to draft quote", "business_operations", "running"],
    ["production-summary", "Morning production summary", "business_operations", "running"],
    ["invoice-matching", "Supplier invoice matching", "financial_administration", "running"],
    ["review-requests", "Google review requests", "customer_experience", "paused"],
    ["sales-digest", "Monday sales digest", "business_intelligence", "running"],
  ];
  const id = Object.fromEntries(automations.map(([slug]) => [slug, randomUUID()]));

  const events = [];
  const approvals = [];
  const ev = (slug, type, ms, summary, subject = null) => {
    if (ms <= now) events.push({ slug, type, ms, summary, subject });
  };

  let quoteNo = 960;
  let invoiceNo = 3190;
  const today = localDay(now);

  for (let d = DAYS - 1; d >= 0; d--) {
    const day = localDay(now - d * 864e5);
    const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
    const weekday = dow >= 1 && dow <= 5;
    const isToday = day === today;

    // Enquiries: answered within minutes, a few slower, a rare one missed (never today).
    const enquiries = weekday ? between(3, 7) : between(0, 2);
    for (let k = 0; k < enquiries; k++) {
      const co = pick(COMPANIES);
      const channel = r() < 0.35 ? "WhatsApp" : "the website";
      const t = at(day, between(7, 17), between(0, 59));
      const s = `enq-${day}-${k}`;
      ev("intake", "enquiry.received", t, `${co} enquiry received from ${channel} and logged in the CRM`, s);
      const roll = r();
      if (roll < 0.03 && !isToday) continue;
      const wait = roll < 0.12 ? between(18, 55) : between(2, 9);
      ev("intake", "reply.sent", t + wait * 6e4, `First reply sent to ${co}`, s);
    }

    if (weekday) {
      for (let k = between(1, 3); k > 0; k--) {
        ev("quote-follow-up", "followup.sent", at(day, 10, between(0, 50)), `Day ${pick([3, 7, 14])} follow-up sent on quote Q-${between(900, 1040)}`);
      }

      // Draft quotes; each asks for approval. Older ones are decided; today's real asks are added below.
      if (!isToday) {
        for (let k = between(1, 2); k > 0; k--) {
          const co = pick(COMPANIES);
          const [part, lo, hi] = pick(PARTS);
          const qty = pick([25, 50, 80, 120, 200, 400]);
          const amount = Math.round((qty * between(lo, hi)) / 10) * 10;
          const no = ++quoteNo;
          const t = at(day, between(8, 15), between(0, 59));
          ev("rfq-to-quote", "run.completed", t, `Quote Q-${no} drafted for ${co} from their RFQ email`);
          const decided = t + between(20, 300) * 6e4;
          const decision = r() < 0.85 ? "approved" : "rejected";
          const title = `Approve quote Q-${no} for ${co}`;
          approvals.push({ slug: "rfq-to-quote", subject: `quote-Q-${no}`, kind: "quote", title, detail: `${qty} ${part}, $${amount.toLocaleString("en-US")}. Drafted from their RFQ. Margin check passed.`, created: t, resolved: decided <= now ? decided : null, decision: decided <= now ? decision : null });
          if (decided <= now) ev("rfq-to-quote", `approval.${decision}`, decided, `Priya ${decision}: ${title}`, `quote-Q-${no}`);
        }
      }

      // Supplier invoices every weekday morning; one bad morning nine days ago.
      const invT = at(day, 8, 15);
      if (d === 9) {
        ev("invoice-matching", "run.failed", invT, "Couldn't open the supplier invoices inbox. Retried at 08:45.");
      }
      const matched = between(6, 18);
      const held = r() < 0.3 ? 1 : 0;
      ev("invoice-matching", "run.completed", d === 9 ? at(day, 8, 45) : invT, `${matched} supplier invoices read and matched to POs${held ? ", 1 held" : ""}`);
      if (held && !isToday) {
        const no = ++invoiceNo;
        const resolved = invT + between(60, 600) * 6e4;
        const decision = r() < 0.6 ? "approved" : "rejected";
        const title = `Invoice INV-${no} doesn't match its PO`;
        approvals.push({ slug: "invoice-matching", subject: `invoice-INV-${no}`, kind: "invoice", title, detail: "Quantity billed is above the PO. Held before payment.", created: invT, resolved: resolved <= now ? resolved : null, decision: resolved <= now ? decision : null });
        if (resolved <= now) ev("invoice-matching", `approval.${decision}`, resolved, `Priya ${decision}: ${title}`, `invoice-INV-${no}`);
      }

      // Production summary at 06:00; one failure two weeks ago.
      if (d === 15) ev("production-summary", "run.failed", at(day, 6, 0), "Morning production summary didn't send: the ERP export was late. Sent at 06:40 instead.");
      ev("production-summary", "run.completed", at(day, d === 15 ? 6 : 6, d === 15 ? 40 : between(0, 3)), "Morning production summary sent to the floor team");

      if (dow === 1) {
        ev("sales-digest", "run.completed", at(day, 7, 0), `Sales digest sent: ${between(9, 22)} quotes out worth $${between(40, 160)}k, ${between(2, 7)} won last week`);
      }

      // Review requests ran until the client paused them about two and a half weeks ago.
      if (d >= 18) {
        for (let k = between(1, 2); k > 0; k--) ev("review-requests", "run.completed", at(day, 15, between(0, 59)), `Google review request sent to ${pick(COMPANIES)}`);
      }
    }
  }

  // The latest production summary failed and is with the botLane team, so Automations shows one needing attention.
  const lastSummary = events.filter((e) => e.slug === "production-summary").sort((a, b) => b.ms - a.ms)[0];
  if (lastSummary) {
    lastSummary.type = "run.failed";
    lastSummary.summary = "Morning production summary didn't send: the ERP export was empty. Your botLane team is on it.";
  }

  // What is waiting on the client right now.
  const minsAgo = (m) => now - m * 6e4;
  ev("rfq-to-quote", "run.completed", minsAgo(92), "Quote Q-1042 drafted for Hallam Engineering from their RFQ email");
  approvals.push({ slug: "rfq-to-quote", subject: "quote-Q-1042", kind: "quote", title: "Approve quote Q-1042 for Hallam Engineering", detail: "200 steel mounting brackets, $4,860. Drafted from their RFQ. Margin check passed.", created: minsAgo(92), resolved: null, decision: null });
  approvals.push({ slug: "invoice-matching", subject: "invoice-INV-3318", kind: "invoice", title: "Invoice INV-3318 doesn't match its PO", detail: "Billed 520 kg, ordered 500 kg. Held before payment.", created: minsAgo(75), resolved: null, decision: null });
  ev("intake", "approval.requested", minsAgo(134), "Kestrel Tools asked for a person on WhatsApp", "handoff-kestrel");
  approvals.push({ slug: "intake", subject: "handoff-kestrel", kind: "handoff", title: "Kestrel Tools wants a person", detail: "Custom alloy enquiry on WhatsApp. Specs collected and attached.", created: minsAgo(134), resolved: null, decision: null });

  const iso = (ms) => new Date(ms).toISOString();
  const last = {};
  for (const e of events) last[e.slug] = Math.max(last[e.slug] ?? 0, e.ms);

  const out = [];
  out.push(`DELETE FROM events WHERE org_id = ${q(DEMO_ORG)};`);
  out.push(`DELETE FROM approvals WHERE org_id = ${q(DEMO_ORG)};`);
  out.push(`DELETE FROM automations WHERE org_id = ${q(DEMO_ORG)};`);
  out.push(`UPDATE orgs SET next_checkin = ${q(iso(at(localDay(now + 3 * 864e5), 10, 0)))} WHERE id = ${q(DEMO_ORG)};`);
  out.push(
    "INSERT INTO automations (id, org_id, slug, name, area, status, created_at, last_event_at) VALUES\n" +
      automations.map(([slug, name, area, status]) => `(${q(id[slug])}, ${q(DEMO_ORG)}, ${q(slug)}, ${q(name)}, ${q(area)}, ${q(status)}, ${q(iso(now - DAYS * 864e5))}, ${q(last[slug] ? iso(last[slug]) : null)})`).join(",\n") +
      ";",
  );
  const decider = `(SELECT id FROM users WHERE email = 'demo@botlane.io')`;
  for (let i = 0; i < approvals.length; i += 80) {
    out.push(
      "INSERT INTO approvals (id, org_id, automation_id, subject_id, kind, title, detail, ref_url, status, created_at, resolved_at, decision, decided_by) VALUES\n" +
        approvals
          .slice(i, i + 80)
          .map((a) => `(${q(randomUUID())}, ${q(DEMO_ORG)}, ${q(id[a.slug])}, ${q(a.subject)}, ${q(a.kind)}, ${q(a.title)}, ${q(a.detail)}, NULL, ${a.resolved ? "'resolved'" : "'open'"}, ${q(iso(a.created))}, ${q(a.resolved ? iso(a.resolved) : null)}, ${q(a.decision)}, ${a.decision ? decider : "NULL"})`)
          .join(",\n") +
        ";",
    );
  }
  events.sort((a, b) => a.ms - b.ms);
  for (let i = 0; i < events.length; i += 150) {
    out.push(
      "INSERT INTO events (id, org_id, automation_id, type, subject_id, summary, ref_url, occurred_at, received_at) VALUES\n" +
        events
          .slice(i, i + 150)
          .map((e) => `(${q(randomUUID())}, ${q(DEMO_ORG)}, ${q(id[e.slug])}, ${q(e.type)}, ${q(e.subject)}, ${q(e.summary)}, NULL, ${q(iso(e.ms))}, ${q(iso(e.ms))})`)
          .join(",\n") +
        ";",
    );
  }
  return {
    statements: out,
    counts: { automations: automations.length, events: events.length, approvals: approvals.length },
    data: { now, automations, events, approvals, last, nextCheckin: at(localDay(now + 3 * 864e5), 10, 0) },
  };
}

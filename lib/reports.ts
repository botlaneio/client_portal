// Builds the weekly report (Monday to Sunday, in the org's time zone) from events and approvals.
// Pure, so it is tested without a database. Every number comes from the data; thin data says so.
import { formatDuration, localDay, median, MIN_REPLIES_FOR_MEDIAN } from "@/lib/today";

export type ReportEventRow = { type: string; subject_id: string | null; occurred_at: string; automation_id: string };
export type ReportApprovalRow = { created_at: string; resolved_at: string | null; decision: "approved" | "rejected" | null };
export type ReportAutomationRow = { id: string; name: string };

export type Delta = { text: string; direction: "better" | "worse" | "same" | "none" };
export type MetricRow = { key: string; label: string; value: string; previous: string; delta: Delta };

export type WeekReport = {
  start: string; // YYYY-MM-DD, a Monday
  label: string; // "23–29 Nov"
  headline: string;
  metrics: MetricRow[];
  highlights: string[];
  byAutomation: { name: string; events: number; failures: number }[];
};

export type ReportsView = { weeks: { start: string; label: string }[]; selected: WeekReport | null };

const DAY_MS = 864e5;
export const WEEKS_SHOWN = 4;

/** Adds days to a YYYY-MM-DD date. */
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** The Monday on or before a YYYY-MM-DD date. */
export function mondayOf(day: string): string {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
}

function weekLabel(start: string): string {
  const end = addDays(start, 6);
  const f = (d: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts }).format(new Date(`${d}T00:00:00Z`));
  const sameMonth = start.slice(5, 7) === end.slice(5, 7);
  return sameMonth ? `${f(start, { day: "numeric" })}–${f(end, { day: "numeric", month: "short" })}` : `${f(start, { day: "numeric", month: "short" })} – ${f(end, { day: "numeric", month: "short" })}`;
}

type Figures = {
  enquiries: number;
  replied: number;
  medianReply: number | null;
  followups: number;
  runs: number;
  failures: number;
  asked: number;
  approved: number;
  rejected: number;
  medianDecision: number | null;
};

function figures(start: string, timezone: string, events: ReportEventRow[], approvals: ReportApprovalRow[], firstReply: Map<string, number>): Figures {
  const inWeek = (iso: string) => mondayOf(localDay(new Date(iso), timezone)) === start;
  const week = events.filter((e) => inWeek(e.occurred_at));
  const count = (type: string) => week.filter((e) => e.type === type).length;

  const enquiries = week.filter((e) => e.type === "enquiry.received");
  const waits: number[] = [];
  let replied = 0;
  for (const e of enquiries) {
    const r = e.subject_id ? firstReply.get(e.subject_id) : undefined;
    const t = Date.parse(e.occurred_at);
    if (r !== undefined && r >= t) {
      replied++;
      waits.push((r - t) / 6e4);
    }
  }

  const decided = approvals.filter((a) => a.decision && a.resolved_at && inWeek(a.resolved_at));
  const decisionWaits = decided.map((a) => (Date.parse(a.resolved_at!) - Date.parse(a.created_at)) / 6e4);

  return {
    enquiries: enquiries.length,
    replied,
    medianReply: waits.length >= MIN_REPLIES_FOR_MEDIAN ? median(waits) : null,
    followups: count("followup.sent"),
    runs: count("run.completed"),
    failures: count("run.failed"),
    asked: approvals.filter((a) => inWeek(a.created_at)).length,
    approved: decided.filter((a) => a.decision === "approved").length,
    rejected: decided.filter((a) => a.decision === "rejected").length,
    medianDecision: decisionWaits.length ? median(decisionWaits) : null,
  };
}

/** Change against last week. `lowerIsBetter` for failures and waiting times. */
export function delta(now: number | null, prev: number | null, lowerIsBetter = false, asDuration = false): Delta {
  if (now === null || prev === null) return { text: "", direction: "none" };
  const diff = now - prev;
  if (Math.abs(diff) < (asDuration ? 0.5 : 1e-9)) return { text: "same as last week", direction: "same" };
  const better = lowerIsBetter ? diff < 0 : diff > 0;
  const size = asDuration ? formatDuration(Math.abs(diff)) : String(Math.abs(diff));
  const word = asDuration ? (diff < 0 ? "faster" : "slower") : diff > 0 ? "more" : "fewer";
  return { text: `${size} ${word}`, direction: better ? "better" : "worse" };
}

const dur = (m: number | null) => (m === null ? "Not enough yet" : formatDuration(m));

export function buildReports(input: {
  now: Date;
  timezone: string;
  events: ReportEventRow[];
  approvals: ReportApprovalRow[];
  automations: ReportAutomationRow[];
  week?: string;
}): ReportsView {
  const { now, timezone } = input;
  const thisWeek = mondayOf(localDay(now, timezone));
  const earliest = input.events.reduce<string | null>((min, e) => (min === null || e.occurred_at < min ? e.occurred_at : min), null);
  const firstWeek = earliest ? mondayOf(localDay(new Date(earliest), timezone)) : thisWeek;

  const weeks: { start: string; label: string }[] = [];
  for (let k = 1; k <= WEEKS_SHOWN; k++) {
    const start = addDays(thisWeek, -7 * k);
    if (start < firstWeek) break;
    weeks.push({ start, label: weekLabel(start) });
  }
  const chosen = weeks.find((w) => w.start === input.week) ?? weeks[0];
  if (!chosen) return { weeks, selected: null };

  const firstReply = new Map<string, number>();
  for (const e of input.events) {
    if (e.type !== "reply.sent" || !e.subject_id) continue;
    const t = Date.parse(e.occurred_at);
    const prev = firstReply.get(e.subject_id);
    if (prev === undefined || t < prev) firstReply.set(e.subject_id, t);
  }

  const prevStart = addDays(chosen.start, -7);
  const cur = figures(chosen.start, timezone, input.events, input.approvals, firstReply);
  const hasPrev = prevStart >= firstWeek;
  const prev = hasPrev ? figures(prevStart, timezone, input.events, input.approvals, firstReply) : null;
  const p = <T,>(f: (x: Figures) => T): T | null => (prev ? f(prev) : null);

  const replyRate = (f: Figures) => (f.enquiries ? `${f.replied} of ${f.enquiries}` : "No enquiries");
  const metrics: MetricRow[] = [
    { key: "enquiries", label: "New enquiries", value: String(cur.enquiries), previous: prev ? String(prev.enquiries) : "—", delta: delta(cur.enquiries, p((f) => f.enquiries)) },
    { key: "replied", label: "Enquiries that got a reply", value: replyRate(cur), previous: prev ? replyRate(prev) : "—", delta: { text: "", direction: "none" } },
    { key: "reply", label: "First reply, median", value: dur(cur.medianReply), previous: prev ? dur(prev.medianReply) : "—", delta: delta(cur.medianReply, p((f) => f.medianReply), true, true) },
    { key: "followups", label: "Follow-ups sent", value: String(cur.followups), previous: prev ? String(prev.followups) : "—", delta: delta(cur.followups, p((f) => f.followups)) },
    { key: "asked", label: "Approvals asked of you", value: String(cur.asked), previous: prev ? String(prev.asked) : "—", delta: { text: "", direction: "none" } },
    {
      key: "decided",
      label: "Approvals decided",
      value: `${cur.approved} approved, ${cur.rejected} rejected`,
      previous: prev ? `${prev.approved} approved, ${prev.rejected} rejected` : "—",
      delta: { text: "", direction: "none" },
    },
    { key: "decision", label: "Time to decide, median", value: cur.medianDecision === null ? "Nothing decided" : formatDuration(cur.medianDecision), previous: prev ? (prev.medianDecision === null ? "Nothing decided" : formatDuration(prev.medianDecision)) : "—", delta: delta(cur.medianDecision, p((f) => f.medianDecision), true, true) },
    { key: "runs", label: "Automation runs completed", value: String(cur.runs), previous: prev ? String(prev.runs) : "—", delta: delta(cur.runs, p((f) => f.runs)) },
    { key: "failures", label: "Runs that failed", value: String(cur.failures), previous: prev ? String(prev.failures) : "—", delta: delta(cur.failures, p((f) => f.failures), true) },
  ];

  // Highlights and per-automation activity for the chosen week.
  const inWeek = (iso: string) => mondayOf(localDay(new Date(iso), timezone)) === chosen.start;
  const week = input.events.filter((e) => inWeek(e.occurred_at));
  const names = new Map(input.automations.map((a) => [a.id, a.name]));
  const perAuto = new Map<string, { events: number; failures: number }>();
  for (const e of week) {
    const r = perAuto.get(e.automation_id) ?? { events: 0, failures: 0 };
    r.events++;
    if (e.type === "run.failed") r.failures++;
    perAuto.set(e.automation_id, r);
  }
  const byAutomation = [...perAuto.entries()]
    .map(([id, r]) => ({ name: names.get(id) ?? "Unknown automation", ...r }))
    .sort((a, b) => b.events - a.events);

  const highlights: string[] = [];
  const perDay = new Map<string, number>();
  for (const e of week) if (e.type === "enquiry.received") perDay.set(localDay(new Date(e.occurred_at), timezone), (perDay.get(localDay(new Date(e.occurred_at), timezone)) ?? 0) + 1);
  const busiest = [...perDay.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (busiest) {
    const day = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long" }).format(new Date(`${busiest[0]}T00:00:00Z`));
    highlights.push(`Busiest day was ${day}, with ${busiest[1]} ${busiest[1] === 1 ? "enquiry" : "enquiries"}.`);
  }
  if (cur.enquiries) {
    const missed = cur.enquiries - cur.replied;
    highlights.push(missed === 0 ? "Every enquiry got a reply." : `${missed} ${missed === 1 ? "enquiry" : "enquiries"} had no reply logged.`);
  }
  if (cur.failures) {
    const failing = byAutomation.filter((a) => a.failures).map((a) => a.name);
    highlights.push(`${cur.failures} ${cur.failures === 1 ? "run" : "runs"} failed (${failing.join(", ")}). Your botLane team looked into ${cur.failures === 1 ? "it" : "them"}.`);
  } else if (cur.runs) highlights.push("No automation runs failed.");

  const headlineParts = [`${cur.enquiries} ${cur.enquiries === 1 ? "enquiry" : "enquiries"}`];
  if (cur.medianReply !== null) headlineParts.push(`first replies in ${formatDuration(cur.medianReply)} (median)`);
  headlineParts.push(`${cur.approved + cur.rejected} ${cur.approved + cur.rejected === 1 ? "approval" : "approvals"} decided`);

  return {
    weeks,
    selected: {
      start: chosen.start,
      label: chosen.label,
      headline: headlineParts.join(", ") + ".",
      metrics,
      highlights,
      byAutomation,
    },
  };
}

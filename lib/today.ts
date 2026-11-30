// Builds everything the Today screen shows from database rows. Pure, so it is tested without a database.
// Rule: every number comes from events; when there isn't enough data, say so instead of showing a figure.

export type ApprovalRow = {
  id: string;
  kind: "quote" | "invoice" | "handoff" | "other";
  title: string;
  detail: string | null;
  ref_url: string | null;
  created_at: string;
  automation_name: string;
};

export type EventRow = {
  id: string;
  type: string;
  subject_id: string | null;
  summary: string;
  ref_url: string | null;
  occurred_at: string;
  automation_name: string;
};

export type TodayInput = {
  now: Date;
  timezone: string;
  orgName: string;
  userName: string;
  approvals: ApprovalRow[]; // open approvals, oldest first
  events: EventRow[]; // the last 8 days, any order
};

export type Stat = { key: string; label: string; value: string; tone: "orange" | "violet" | "pink" | "sky"; note?: string };

export type TodayView = {
  dateLine: string;
  headline: string;
  subline: string;
  stats: Stat[];
  waiting: (ApprovalRow & { number: string; tone: "orange" | "coral" | "violet" | "sky"; since: string })[];
  ran: { id: string; time: string; summary: string; ref_url: string | null; tone: "orange" | "violet" | "pink" | "sky" | "coral" }[];
};

export const MIN_REPLIES_FOR_MEDIAN = 5;
const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

/** YYYY-MM-DD of an instant in a time zone. */
export function localDay(d: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

function localHour(d: Date, timezone: string): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" }).format(d));
}

function clock(d: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
}

export function formatDuration(minutes: number): string {
  if (minutes < 1) return "under 1 min";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 48 * 60) {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  return `${Math.round(minutes / 1440)} days`;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Minutes from each enquiry to its first reply, for enquiries in the window that got one. */
export function firstReplyMinutes(events: EventRow[], since: Date): number[] {
  const firstReply = new Map<string, number>();
  for (const e of events) {
    if (e.type !== "reply.sent" || !e.subject_id) continue;
    const t = Date.parse(e.occurred_at);
    const prev = firstReply.get(e.subject_id);
    if (prev === undefined || t < prev) firstReply.set(e.subject_id, t);
  }
  const out: number[] = [];
  for (const e of events) {
    if (e.type !== "enquiry.received" || !e.subject_id) continue;
    const t = Date.parse(e.occurred_at);
    if (t < since.getTime()) continue;
    const r = firstReply.get(e.subject_id);
    if (r !== undefined && r >= t) out.push((r - t) / 6e4);
  }
  return out;
}

function toneForType(type: string): TodayView["ran"][number]["tone"] {
  if (type.startsWith("enquiry.") || type.startsWith("reply.")) return "violet";
  if (type.startsWith("followup.")) return "pink";
  if (type === "run.failed") return "coral";
  if (type.startsWith("approval.") || type.startsWith("invoice.") || type.startsWith("quote.")) return "orange";
  return "sky";
}

const KIND_TONE = { quote: "orange", invoice: "coral", handoff: "violet", other: "sky" } as const;

export function buildToday(input: TodayInput): TodayView {
  const { now, timezone } = input;
  const today = localDay(now, timezone);
  const isToday = (iso: string) => localDay(new Date(iso), timezone) === today;
  const todays = input.events.filter((e) => isToday(e.occurred_at));
  const count = (type: string) => todays.filter((e) => e.type === type).length;

  const hour = localHour(now, timezone);
  const part = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const first = input.userName.trim().split(/\s+/)[0] || "there";
  const n = input.approvals.length;
  const needs =
    n === 0
      ? "Nothing needs you right now. Everything ran on its own."
      : `${n < WORDS.length ? WORDS[n] : n} ${n === 1 ? "thing needs" : "things need"} you. Everything else ran on its own.`;

  const enquiries = todays.filter((e) => e.type === "enquiry.received");
  const repliedSubjects = new Set(todays.filter((e) => e.type === "reply.sent" && e.subject_id).map((e) => e.subject_id));
  const replied = enquiries.filter((e) => e.subject_id && repliedSubjects.has(e.subject_id)).length;
  const failed = count("run.failed");
  const parts: string[] = [];
  if (enquiries.length === 0) parts.push("No new enquiries yet today.");
  else if (replied === enquiries.length)
    parts.push(`${enquiries.length} ${enquiries.length === 1 ? "enquiry" : "enquiries"} came in today and ${enquiries.length === 1 ? "it" : "each"} got a reply.`);
  else parts.push(`${enquiries.length} ${enquiries.length === 1 ? "enquiry" : "enquiries"} came in today; ${replied} replied to so far.`);
  if (failed) parts.push(`${failed} automation ${failed === 1 ? "run" : "runs"} failed today.`);

  const weekAgo = new Date(now.getTime() - 7 * 864e5);
  const replies = firstReplyMinutes(input.events, weekAgo);
  const med = replies.length >= MIN_REPLIES_FOR_MEDIAN ? median(replies) : null;

  const dateLine = `${input.orgName} · ${new Intl.DateTimeFormat("en-GB", { timeZone: timezone, weekday: "long", day: "numeric", month: "long" }).format(now)}`;

  return {
    dateLine,
    headline: `Good ${part}, ${first}. ${needs}`,
    subline: parts.join(" "),
    stats: [
      { key: "waiting", label: "Waiting on you", value: String(n), tone: "orange" },
      { key: "enquiries", label: "New enquiries today", value: String(enquiries.length), tone: "violet" },
      { key: "followups", label: "Follow-ups sent today", value: String(count("followup.sent")), tone: "pink" },
      med === null
        ? { key: "reply", label: "First reply, median", value: "Not enough yet", tone: "sky", note: `Shown once ${MIN_REPLIES_FOR_MEDIAN} enquiries in 7 days have a reply` }
        : { key: "reply", label: "First reply, median", value: formatDuration(med), tone: "sky", note: `${replies.length} enquiries, last 7 days` },
    ],
    waiting: input.approvals.map((a, i) => ({
      ...a,
      number: String(i + 1).padStart(2, "0"),
      tone: KIND_TONE[a.kind],
      since: isToday(a.created_at) ? `today ${clock(new Date(a.created_at), timezone)}` : localDay(new Date(a.created_at), timezone),
    })),
    ran: [...todays]
      .filter((e) => e.type !== "approval.resolved")
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
      .slice(0, 8)
      .map((e) => ({ id: e.id, time: clock(new Date(e.occurred_at), timezone), summary: e.summary, ref_url: e.ref_url, tone: toneForType(e.type) })),
  };
}

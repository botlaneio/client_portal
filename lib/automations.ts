// Builds the Automations screen: every automation grouped by area, with its health and recent run log.
// Pure, so it is tested without a database. Every figure comes from events.
import { AREAS, type Area } from "@/lib/events";
import { localDay } from "@/lib/today";

export type AutomationRow = {
  id: string;
  slug: string;
  name: string;
  area: Area | null;
  status: "running" | "paused";
  last_event_at: string | null;
};

export type AutomationEventRow = {
  id: string;
  automation_id: string;
  type: string;
  summary: string;
  ref_url: string | null;
  occurred_at: string;
};

export type Health = "healthy" | "attention" | "quiet" | "paused";
export type Tone = "orange" | "violet" | "pink" | "sky" | "coral";

export type AutomationCard = {
  id: string;
  name: string;
  health: Health;
  healthLabel: string;
  lastActivity: string;
  activity7d: number;
  failures7d: number;
  log: { id: string; when: string; summary: string; ref_url: string | null; tone: Tone; failed: boolean }[];
};

export type AutomationsView = {
  summary: string;
  groups: { area: Area | "other"; label: string; automations: AutomationCard[] }[];
};

export const AREA_LABELS: Record<Area | "other", string> = {
  customer_acquisition: "Customer acquisition",
  ai_front_office: "AI front office",
  business_operations: "Business operations",
  financial_administration: "Financial administration",
  customer_experience: "Customer experience",
  business_intelligence: "Business intelligence",
  other: "Other",
};

const LOG_LENGTH = 8;
const WEEK_MS = 7 * 864e5;

export function toneForType(type: string): Tone {
  if (type === "run.failed") return "coral";
  if (type.startsWith("enquiry.") || type.startsWith("reply.")) return "violet";
  if (type.startsWith("followup.")) return "pink";
  if (type.startsWith("approval.") || type.startsWith("invoice.") || type.startsWith("quote.")) return "orange";
  return "sky";
}

/** "just now", "12 min ago", "3 h ago", "yesterday", "4 days ago", or the date. */
export function timeAgo(iso: string, now: Date, timezone: string): string {
  const mins = (now.getTime() - Date.parse(iso)) / 6e4;
  if (mins < 1) return "just now";
  if (mins < 60) return `${Math.floor(mins)} min ago`;
  if (mins < 24 * 60 && localDay(new Date(iso), timezone) === localDay(now, timezone)) return `${Math.floor(mins / 60)} h ago`;
  const yesterday = localDay(new Date(now.getTime() - 864e5), timezone);
  if (localDay(new Date(iso), timezone) === yesterday) return "yesterday";
  const days = Math.round(mins / 1440);
  if (days <= 14) return `${days} days ago`;
  return new Intl.DateTimeFormat("en-GB", { timeZone: timezone, day: "numeric", month: "short" }).format(new Date(iso));
}

function logTime(iso: string, now: Date, timezone: string): string {
  const d = new Date(iso);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  if (localDay(d, timezone) === localDay(now, timezone)) return time;
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, weekday: "short", day: "numeric", month: "short" }).format(d);
  return `${day}, ${time}`;
}

/** Healthy unless paused, the latest run failed, or nothing happened in 7 days. */
export function healthOf(a: AutomationRow, events: AutomationEventRow[], now: Date): { health: Health; label: string } {
  if (a.status === "paused") return { health: "paused", label: "Paused" };
  const latest = events[0];
  if (latest?.type === "run.failed") return { health: "attention", label: "Needs attention" };
  const recent = events.some((e) => now.getTime() - Date.parse(e.occurred_at) <= WEEK_MS);
  if (!recent) return { health: "quiet", label: "Quiet this week" };
  return { health: "healthy", label: "Running" };
}

export function buildAutomations(input: {
  now: Date;
  timezone: string;
  automations: AutomationRow[];
  events: AutomationEventRow[]; // recent events, any order
}): AutomationsView {
  const { now, timezone } = input;
  const byAutomation = new Map<string, AutomationEventRow[]>();
  for (const e of [...input.events].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))) {
    const list = byAutomation.get(e.automation_id) ?? [];
    list.push(e);
    byAutomation.set(e.automation_id, list);
  }

  const cards = input.automations.map((a): AutomationCard & { area: Area | "other" } => {
    const events = byAutomation.get(a.id) ?? [];
    const week = events.filter((e) => now.getTime() - Date.parse(e.occurred_at) <= WEEK_MS);
    const { health, label } = healthOf(a, events, now);
    const last = events[0]?.occurred_at ?? a.last_event_at;
    return {
      id: a.id,
      area: a.area ?? "other",
      name: a.name,
      health,
      healthLabel: label,
      lastActivity: last ? timeAgo(last, now, timezone) : "No activity yet",
      activity7d: week.length,
      failures7d: week.filter((e) => e.type === "run.failed").length,
      log: events.slice(0, LOG_LENGTH).map((e) => ({
        id: e.id,
        when: logTime(e.occurred_at, now, timezone),
        summary: e.summary,
        ref_url: e.ref_url,
        tone: toneForType(e.type),
        failed: e.type === "run.failed",
      })),
    };
  });

  const order: (Area | "other")[] = [...AREAS, "other"];
  const groups = order
    .map((area) => ({
      area,
      label: AREA_LABELS[area],
      automations: cards
        .filter((c) => c.area === area)
        .sort((x, y) => x.name.localeCompare(y.name))
        .map(({ area: _area, ...card }) => card),
    }))
    .filter((g) => g.automations.length > 0);

  const total = cards.length;
  const attention = cards.filter((c) => c.health === "attention").length;
  const paused = cards.filter((c) => c.health === "paused").length;
  const fine = total - attention - paused;
  const parts: string[] = [];
  if (total === 0) parts.push("No automations have reported in yet.");
  else {
    parts.push(`${total} ${total === 1 ? "automation" : "automations"}, ${fine} running on ${fine === 1 ? "its" : "their"} own.`);
    if (attention) parts.push(`${attention} ${attention === 1 ? "needs" : "need"} attention; your botLane team has been told.`);
    if (paused) parts.push(`${paused} paused.`);
  }
  return { summary: parts.join(" "), groups };
}

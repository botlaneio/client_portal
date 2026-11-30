// The event contract automations use to report into the portal (POST /api/events).
// Pure validation lives here so it can be tested without a database.

export const AREAS = [
  "customer_acquisition",
  "ai_front_office",
  "business_operations",
  "financial_administration",
  "customer_experience",
  "business_intelligence",
] as const;
export type Area = (typeof AREAS)[number];

export const APPROVAL_KINDS = ["quote", "invoice", "handoff", "other"] as const;
export type ApprovalKind = (typeof APPROVAL_KINDS)[number];

export type IncomingEvent = {
  type: string;
  automation: { slug: string; name?: string; area?: Area };
  summary: string;
  occurred_at: string;
  subject_id?: string;
  ref_url?: string;
  idempotency_key?: string;
  approval?: { kind: ApprovalKind; title: string; detail?: string };
};

export type ValidationResult = { ok: true; event: IncomingEvent } | { ok: false; error: string };

const TYPE_RE = /^[a-z][a-z_]*\.[a-z][a-z_]*$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;
const MAX_SKEW_MS = 10 * 60 * 1000;
const MAX_AGE_MS = 30 * 864e5;

function str(v: unknown, max: number): string | undefined {
  return typeof v === "string" && v.trim() !== "" && v.length <= max ? v.trim() : undefined;
}

/** Checks one event from an automation. `now` is injectable for tests. */
export function validateEvent(input: unknown, now = Date.now()): ValidationResult {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return { ok: false, error: "event must be an object" };
  const e = input as Record<string, unknown>;

  const type = str(e.type, 64);
  if (!type || !TYPE_RE.test(type)) return { ok: false, error: "type must look like noun.verb, e.g. enquiry.received" };

  const a = e.automation as Record<string, unknown> | undefined;
  const slug = a && str(a.slug, 63);
  if (!slug || !SLUG_RE.test(slug)) return { ok: false, error: "automation.slug is required: lower-case letters, digits and dashes" };
  const name = a.name === undefined ? undefined : str(a.name, 80);
  if (a.name !== undefined && !name) return { ok: false, error: "automation.name must be 1-80 characters" };
  if (a.area !== undefined && !AREAS.includes(a.area as Area)) return { ok: false, error: `automation.area must be one of ${AREAS.join(", ")}` };

  const summary = str(e.summary, 280);
  if (!summary) return { ok: false, error: "summary is required, up to 280 characters" };

  let occurred = now;
  if (e.occurred_at !== undefined) {
    occurred = typeof e.occurred_at === "string" ? Date.parse(e.occurred_at) : NaN;
    if (Number.isNaN(occurred)) return { ok: false, error: "occurred_at must be an ISO 8601 time" };
    if (occurred > now + MAX_SKEW_MS) return { ok: false, error: "occurred_at is in the future" };
    if (occurred < now - MAX_AGE_MS) return { ok: false, error: "occurred_at is more than 30 days old" };
  }

  const subject_id = e.subject_id === undefined ? undefined : str(e.subject_id, 128);
  if (e.subject_id !== undefined && !subject_id) return { ok: false, error: "subject_id must be 1-128 characters" };

  let ref_url: string | undefined;
  if (e.ref_url !== undefined) {
    try {
      const u = new URL(String(e.ref_url));
      if (u.protocol !== "https:") throw new Error();
      ref_url = u.toString();
    } catch {
      return { ok: false, error: "ref_url must be an https URL" };
    }
  }

  const idempotency_key = e.idempotency_key === undefined ? undefined : str(e.idempotency_key, 128);
  if (e.idempotency_key !== undefined && !idempotency_key) return { ok: false, error: "idempotency_key must be 1-128 characters" };

  let approval: IncomingEvent["approval"];
  if (type === "approval.requested") {
    const ap = e.approval as Record<string, unknown> | undefined;
    if (!subject_id) return { ok: false, error: "approval.requested needs a subject_id" };
    if (!ap || !APPROVAL_KINDS.includes(ap.kind as ApprovalKind)) return { ok: false, error: `approval.kind must be one of ${APPROVAL_KINDS.join(", ")}` };
    const title = str(ap.title, 120);
    if (!title) return { ok: false, error: "approval.title is required, up to 120 characters" };
    const detail = ap.detail === undefined ? undefined : str(ap.detail, 280);
    approval = { kind: ap.kind as ApprovalKind, title, detail };
  }
  if (type === "approval.resolved" && !subject_id) return { ok: false, error: "approval.resolved needs the subject_id of the approval" };

  return {
    ok: true,
    event: {
      type,
      automation: { slug, name, area: a.area as Area | undefined },
      summary,
      occurred_at: new Date(occurred).toISOString(),
      subject_id,
      ref_url,
      idempotency_key,
      approval,
    },
  };
}

/** Turns "quote-follow-up" into "Quote follow up" for automations reported before botLane names them. */
export function nameFromSlug(slug: string): string {
  const words = slug.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

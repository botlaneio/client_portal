import { describe, expect, it } from "vitest";
import { nameFromSlug, validateEvent } from "@/lib/events";

const NOW = Date.parse("2026-11-30T12:00:00Z");
const base = { type: "enquiry.received", automation: { slug: "intake" }, summary: "Orbit Plastics enquiry logged" };

describe("validateEvent", () => {
  it("accepts a minimal event and stamps occurred_at with now", () => {
    const r = validateEvent(base, NOW);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.event.occurred_at).toBe("2026-11-30T12:00:00.000Z");
  });

  it("rejects bad types, slugs and missing summaries", () => {
    expect(validateEvent({ ...base, type: "Enquiry" }, NOW).ok).toBe(false);
    expect(validateEvent({ ...base, automation: { slug: "Bad Slug" } }, NOW).ok).toBe(false);
    expect(validateEvent({ ...base, summary: "  " }, NOW).ok).toBe(false);
    expect(validateEvent({ ...base, summary: "x".repeat(281) }, NOW).ok).toBe(false);
    expect(validateEvent([base], NOW).ok).toBe(false);
  });

  it("rejects times in the future or older than 30 days", () => {
    expect(validateEvent({ ...base, occurred_at: "2026-11-30T12:30:00Z" }, NOW).ok).toBe(false);
    expect(validateEvent({ ...base, occurred_at: "2026-10-01T00:00:00Z" }, NOW).ok).toBe(false);
    expect(validateEvent({ ...base, occurred_at: "2026-11-30T11:00:00Z" }, NOW).ok).toBe(true);
  });

  it("only allows https links", () => {
    expect(validateEvent({ ...base, ref_url: "javascript:alert(1)" }, NOW).ok).toBe(false);
    expect(validateEvent({ ...base, ref_url: "http://crm.example.com/1" }, NOW).ok).toBe(false);
    expect(validateEvent({ ...base, ref_url: "https://crm.example.com/1" }, NOW).ok).toBe(true);
  });

  it("needs a subject and approval details to open an approval", () => {
    const ap = { ...base, type: "approval.requested", approval: { kind: "quote", title: "Approve Q-1042" } };
    expect(validateEvent(ap, NOW).ok).toBe(false);
    expect(validateEvent({ ...ap, subject_id: "q-1042", approval: { kind: "wire", title: "x" } }, NOW).ok).toBe(false);
    const ok = validateEvent({ ...ap, subject_id: "q-1042" }, NOW);
    expect(ok.ok && ok.event.approval?.kind).toBe("quote");
    expect(validateEvent({ ...base, type: "approval.resolved" }, NOW).ok).toBe(false);
  });

  it("checks the solution area", () => {
    expect(validateEvent({ ...base, automation: { slug: "intake", area: "sales" } }, NOW).ok).toBe(false);
    expect(validateEvent({ ...base, automation: { slug: "intake", area: "ai_front_office" } }, NOW).ok).toBe(true);
  });
});

describe("nameFromSlug", () => {
  it("makes a readable name", () => expect(nameFromSlug("quote-follow-up")).toBe("Quote follow up"));
});

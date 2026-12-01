import { describe, expect, it } from "vitest";
import { addDays, buildReports, delta, mondayOf, type ReportEventRow } from "@/lib/reports";

const TZ = "America/Denver";
const NOW = new Date("2026-12-02T18:00:00Z"); // Wednesday 2 Dec, 11:00 in Denver

const ev = (type: string, iso: string, subject: string | null = null, automation_id = "intake"): ReportEventRow => ({ type, subject_id: subject, occurred_at: iso, automation_id });

/** n enquiries on a day, each answered after `wait` minutes. */
function enquiries(day: string, n: number, wait: number, prefix: string): ReportEventRow[] {
  const out: ReportEventRow[] = [];
  for (let i = 0; i < n; i++) {
    const t = Date.parse(`${day}T16:00:00Z`) + i * 6e5;
    out.push(ev("enquiry.received", new Date(t).toISOString(), `${prefix}${i}`));
    out.push(ev("reply.sent", new Date(t + wait * 6e4).toISOString(), `${prefix}${i}`));
  }
  return out;
}

describe("week maths", () => {
  it("finds Mondays and adds days", () => {
    expect(mondayOf("2026-12-02")).toBe("2026-11-30");
    expect(mondayOf("2026-11-30")).toBe("2026-11-30");
    expect(mondayOf("2026-11-29")).toBe("2026-11-23");
    expect(addDays("2026-11-30", -7)).toBe("2026-11-23");
  });
  it("describes changes, with lower-is-better measures", () => {
    expect(delta(10, 7)).toEqual({ text: "3 more", direction: "better" });
    expect(delta(2, 0, true)).toEqual({ text: "2 more", direction: "worse" });
    expect(delta(4, 6, true, true)).toEqual({ text: "2 min faster", direction: "better" });
    expect(delta(5, 5)).toEqual({ text: "same as last week", direction: "same" });
    expect(delta(null, 5).direction).toBe("none");
  });
});

describe("buildReports", () => {
  const events = [
    ...enquiries("2026-11-17", 5, 10, "a"), // week of 16 Nov
    ...enquiries("2026-11-24", 4, 4, "b"), // week of 23 Nov, Tuesday
    ...enquiries("2026-11-26", 2, 6, "c"), // Thursday
    ev("enquiry.received", "2026-11-27T16:00:00Z", "d0"), // never answered
    ev("run.failed", "2026-11-25T16:00:00Z", null, "ops"),
    ev("run.completed", "2026-11-25T17:00:00Z", null, "ops"),
    ...enquiries("2026-12-01", 3, 2, "e"), // this week: not reported yet
  ];
  const approvals = [
    { created_at: "2026-11-24T16:00:00Z", resolved_at: "2026-11-24T17:00:00Z", decision: "approved" as const },
    { created_at: "2026-11-25T16:00:00Z", resolved_at: "2026-11-25T16:30:00Z", decision: "rejected" as const },
    { created_at: "2026-11-26T16:00:00Z", resolved_at: null, decision: null },
  ];
  const automations = [{ id: "intake", name: "Intake" }, { id: "ops", name: "Ops" }];

  it("lists only complete weeks, newest first, back to the first data", () => {
    const view = buildReports({ now: NOW, timezone: TZ, events, approvals, automations });
    expect(view.weeks.map((w) => w.start)).toEqual(["2026-11-23", "2026-11-16"]);
    expect(view.weeks[0].label).toBe("23–29 Nov");
  });

  it("reports the latest complete week against the one before", () => {
    const r = buildReports({ now: NOW, timezone: TZ, events, approvals, automations }).selected!;
    const m = Object.fromEntries(r.metrics.map((x) => [x.key, x]));
    expect(m.enquiries).toMatchObject({ value: "7", previous: "5", delta: { text: "2 more", direction: "better" } });
    expect(m.replied.value).toBe("6 of 7");
    expect(m.reply).toMatchObject({ value: "4 min", previous: "10 min", delta: { text: "6 min faster", direction: "better" } });
    expect(m.asked.value).toBe("3");
    expect(m.decided.value).toBe("1 approved, 1 rejected");
    expect(m.decision.value).toBe("45 min");
    expect(m.failures).toMatchObject({ value: "1", delta: { direction: "worse" } });
    expect(r.highlights).toEqual([
      "Busiest day was Tuesday, with 4 enquiries.",
      "1 enquiry had no reply logged.",
      "1 run failed (Ops). Your botLane team looked into it.",
    ]);
    expect(r.byAutomation[0]).toEqual({ name: "Intake", events: 13, failures: 0 });
    expect(r.headline).toBe("7 enquiries, first replies in 4 min (median), 2 approvals decided.");
  });

  it("can open an older week, which has nothing earlier to compare with", () => {
    const r = buildReports({ now: NOW, timezone: TZ, events, approvals, automations, week: "2026-11-16" }).selected!;
    expect(r.metrics[0]).toMatchObject({ value: "5", previous: "—", delta: { direction: "none" } });
  });

  it("has no report before the first full week", () => {
    expect(buildReports({ now: NOW, timezone: TZ, events: enquiries("2026-12-01", 1, 2, "z"), approvals: [], automations }).selected).toBeNull();
  });
});

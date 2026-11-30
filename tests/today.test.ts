import { describe, expect, it } from "vitest";
import { buildToday, firstReplyMinutes, formatDuration, localDay, median, type EventRow } from "@/lib/today";

const TZ = "America/Denver"; // UTC-7 in winter
const NOW = new Date("2026-11-30T16:30:00Z"); // 09:30 in Denver

let n = 0;
const ev = (type: string, iso: string, subject: string | null = null, summary = type): EventRow => ({
  id: String(++n), type, subject_id: subject, summary, ref_url: null, occurred_at: iso, automation_name: "Intake",
});

const input = (events: EventRow[], approvals = 0) => ({
  now: NOW, timezone: TZ, orgName: "Northfield Fabrication", userName: "Priya Shah", events,
  approvals: Array.from({ length: approvals }, (_, i) => ({
    id: `a${i}`, kind: "quote" as const, title: `Item ${i}`, detail: null, ref_url: null, created_at: "2026-11-30T15:00:00Z", automation_name: "RFQ",
  })),
});

describe("helpers", () => {
  it("finds the local day in the org's time zone", () => {
    expect(localDay(new Date("2026-12-01T05:00:00Z"), TZ)).toBe("2026-11-30");
    expect(localDay(new Date("2026-12-01T05:00:00Z"), "Asia/Kolkata")).toBe("2026-12-01");
  });
  it("takes a true median", () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
  it("formats durations", () => {
    expect(formatDuration(0.5)).toBe("under 1 min");
    expect(formatDuration(4.2)).toBe("4 min");
    expect(formatDuration(80)).toBe("1 h 20 min");
    expect(formatDuration(60 * 72)).toBe("3 days");
  });
  it("measures to the first reply only", () => {
    const events = [
      ev("enquiry.received", "2026-11-30T15:00:00Z", "s1"),
      ev("reply.sent", "2026-11-30T15:10:00Z", "s1"),
      ev("reply.sent", "2026-11-30T15:04:00Z", "s1"),
      ev("enquiry.received", "2026-11-30T15:00:00Z", "s2"), // never answered
    ];
    expect(firstReplyMinutes(events, new Date("2026-11-29T00:00:00Z"))).toEqual([4]);
  });
});

describe("buildToday", () => {
  it("greets by local time and counts what needs the client", () => {
    const v = buildToday(input([], 3));
    expect(v.headline).toBe("Good morning, Priya. Three things need you. Everything else ran on its own.");
    expect(v.dateLine).toBe("Northfield Fabrication · Monday 30 November");
    expect(v.waiting.map((w) => w.number)).toEqual(["01", "02", "03"]);
  });

  it("says so when nothing is waiting or nothing came in", () => {
    const v = buildToday(input([]));
    expect(v.headline).toContain("Nothing needs you right now.");
    expect(v.subline).toBe("No new enquiries yet today.");
  });

  it("only counts today's events, in the org's time zone", () => {
    const v = buildToday(input([
      ev("enquiry.received", "2026-11-30T14:00:00Z", "a"), // 07:00 local, today
      ev("reply.sent", "2026-11-30T14:03:00Z", "a"),
      ev("enquiry.received", "2026-11-30T06:00:00Z", "b"), // 23:00 local yesterday
      ev("followup.sent", "2026-11-30T15:00:00Z"),
    ]));
    expect(v.stats.find((s) => s.key === "enquiries")?.value).toBe("1");
    expect(v.stats.find((s) => s.key === "followups")?.value).toBe("1");
    expect(v.subline).toBe("1 enquiry came in today and it got a reply.");
    expect(v.ran.map((r) => r.time)).toEqual(["08:00", "07:03", "07:00"]);
  });

  it("hides the median until there are enough replies", () => {
    const few = [ev("enquiry.received", "2026-11-30T14:00:00Z", "a"), ev("reply.sent", "2026-11-30T14:03:00Z", "a")];
    expect(buildToday(input(few)).stats.find((s) => s.key === "reply")?.value).toBe("Not enough yet");

    const many = Array.from({ length: 5 }, (_, i) => [
      ev("enquiry.received", `2026-11-2${i + 4}T14:00:00Z`, `m${i}`),
      ev("reply.sent", `2026-11-2${i + 4}T14:0${i + 1}:00Z`, `m${i}`),
    ]).flat();
    expect(buildToday(input(many)).stats.find((s) => s.key === "reply")?.value).toBe("3 min");
  });

  it("mentions failed runs", () => {
    const v = buildToday(input([ev("run.failed", "2026-11-30T15:00:00Z")]));
    expect(v.subline).toContain("1 automation run failed today.");
  });
});

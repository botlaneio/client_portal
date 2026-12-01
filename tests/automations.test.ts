import { describe, expect, it } from "vitest";
import { buildAutomations, healthOf, timeAgo, type AutomationEventRow, type AutomationRow } from "@/lib/automations";

const TZ = "America/Denver";
const NOW = new Date("2026-11-30T16:30:00Z"); // Monday 09:30 in Denver

const auto = (id: string, area: AutomationRow["area"], status: AutomationRow["status"] = "running"): AutomationRow => ({
  id, slug: id, name: `Auto ${id}`, area, status, last_event_at: null,
});
let n = 0;
const ev = (automation_id: string, type: string, iso: string): AutomationEventRow => ({
  id: String(++n), automation_id, type, summary: `${type} ${n}`, ref_url: null, occurred_at: iso,
});

describe("timeAgo", () => {
  it("reads naturally", () => {
    expect(timeAgo("2026-11-30T16:29:40Z", NOW, TZ)).toBe("just now");
    expect(timeAgo("2026-11-30T16:18:00Z", NOW, TZ)).toBe("12 min ago");
    expect(timeAgo("2026-11-30T13:00:00Z", NOW, TZ)).toBe("3 h ago");
    expect(timeAgo("2026-11-29T20:00:00Z", NOW, TZ)).toBe("yesterday");
    expect(timeAgo("2026-11-26T16:00:00Z", NOW, TZ)).toBe("4 days ago");
    expect(timeAgo("2026-10-01T16:00:00Z", NOW, TZ)).toBe("1 Oct");
  });
});

describe("health", () => {
  it("flags a failed latest run, a pause, and a quiet week", () => {
    expect(healthOf(auto("a", null, "paused"), [], NOW).health).toBe("paused");
    expect(healthOf(auto("a", null), [ev("a", "run.failed", "2026-11-30T14:00:00Z"), ev("a", "run.completed", "2026-11-29T14:00:00Z")], NOW).health).toBe("attention");
    expect(healthOf(auto("a", null), [ev("a", "run.completed", "2026-11-30T15:00:00Z"), ev("a", "run.failed", "2026-11-29T14:00:00Z")], NOW).health).toBe("healthy");
    expect(healthOf(auto("a", null), [ev("a", "run.completed", "2026-11-20T15:00:00Z")], NOW).health).toBe("quiet");
  });
});

describe("buildAutomations", () => {
  it("groups by area in a fixed order and summarises health", () => {
    const view = buildAutomations({
      now: NOW,
      timezone: TZ,
      automations: [auto("ops", "business_operations"), auto("intake", "ai_front_office"), auto("x", null), auto("p", "customer_experience", "paused")],
      events: [
        ev("intake", "enquiry.received", "2026-11-30T15:00:00Z"),
        ev("intake", "reply.sent", "2026-11-30T15:04:00Z"),
        ev("ops", "run.failed", "2026-11-30T14:00:00Z"),
        ev("x", "run.completed", "2026-11-28T14:00:00Z"),
      ],
    });
    expect(view.groups.map((g) => g.area)).toEqual(["ai_front_office", "business_operations", "customer_experience", "other"]);
    const intake = view.groups[0].automations[0];
    expect(intake.activity7d).toBe(2);
    expect(intake.log[0].summary).toMatch(/^reply.sent/); // newest first
    expect(view.groups[1].automations[0]).toMatchObject({ health: "attention", failures7d: 1 });
    expect(view.summary).toBe("4 automations, 2 running on their own. 1 needs attention; your botLane team has been told. 1 paused.");
  });
  it("says so when nothing has reported", () => {
    expect(buildAutomations({ now: NOW, timezone: TZ, automations: [], events: [] })).toEqual({ summary: "No automations have reported in yet.", groups: [] });
  });
});

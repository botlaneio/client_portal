import { describe, expect, it } from "vitest";
import { canDecide, decisionLabels, decisionSummary, doneNotice, parseDecision } from "@/lib/decisions";

describe("decisions", () => {
  it("accepts only approve and reject", () => {
    expect(parseDecision("approve")).toBe("approved");
    expect(parseDecision("reject")).toBe("rejected");
    expect(parseDecision("approved")).toBeNull();
    expect(parseDecision(null)).toBeNull();
  });
  it("keeps viewers read-only", () => {
    expect(canDecide("owner")).toBe(true);
    expect(canDecide("member")).toBe(true);
    expect(canDecide("viewer")).toBe(false);
  });
  it("words the buttons for the kind of item", () => {
    expect(decisionLabels("quote")).toEqual({ approve: "Approve", reject: "Reject" });
    expect(decisionLabels("handoff").approve).toBe("I'll take it");
    expect(decisionLabels("invoice").reject).toBe("Hold");
  });
  it("writes a short timeline line with the first name", () => {
    expect(decisionSummary("Priya Shah", "approved", "Approve quote Q-1042")).toBe("Priya approved: Approve quote Q-1042");
    expect(decisionSummary("", "rejected", "x".repeat(400))).toHaveLength(280);
  });
  it("only shows known notices", () => {
    expect(doneNotice("approved")).toMatch(/^Approved/);
    expect(doneNotice("<script>")).toBeNull();
    expect(doneNotice(undefined)).toBeNull();
  });
});

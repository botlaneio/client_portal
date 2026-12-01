// Approve and reject from the dashboard. Pure helpers, tested without a database.
import type { ApprovalKind } from "@/lib/events";
import type { Role } from "@/lib/auth/session";

export const DECISIONS = ["approved", "rejected"] as const;
export type Decision = (typeof DECISIONS)[number];

/** The form posts "approve" or "reject"; anything else is refused. */
export function parseDecision(value: unknown): Decision | null {
  if (value === "approve") return "approved";
  if (value === "reject") return "rejected";
  return null;
}

/** Viewers can look but not decide. */
export function canDecide(role: Role): boolean {
  return role === "owner" || role === "member";
}

/** Button wording that fits what is being asked. */
export function decisionLabels(kind: ApprovalKind): { approve: string; reject: string } {
  switch (kind) {
    case "quote":
      return { approve: "Approve", reject: "Reject" };
    case "invoice":
      return { approve: "Approve payment", reject: "Hold" };
    case "handoff":
      return { approve: "I'll take it", reject: "Not needed" };
    default:
      return { approve: "Approve", reject: "Reject" };
  }
}

/** The line written to the timeline, e.g. "Priya approved: Approve quote Q-1042 for Hallam Engineering". */
export function decisionSummary(userName: string, decision: Decision, title: string): string {
  const first = userName.trim().split(/\s+/)[0] || "Someone";
  return `${first} ${decision === "approved" ? "approved" : "rejected"}: ${title}`.slice(0, 280);
}

/** The notice shown on Today after a decision, from the ?done= value. */
export function doneNotice(value: string | undefined): string | null {
  if (value === "approved") return "Approved. The automation that asked picks it up from here.";
  if (value === "rejected") return "Rejected. The automation that asked won't go ahead with it.";
  if (value === "gone") return "That item was already settled, so nothing changed.";
  if (value === "viewer") return "Your access is view-only, so you can't approve or reject. Ask the account owner.";
  return null;
}

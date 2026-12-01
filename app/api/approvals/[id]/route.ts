import { getSession } from "@/lib/auth/session";
import { canDecide, decisionSummary, parseDecision } from "@/lib/decisions";
import { db, nowIso } from "@/lib/db";
import { newId } from "@/lib/crypto";
import { sameOrigin, seeOther } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Approve or reject one open approval from the Today page (form POST, field "decision" = approve | reject).
 * Only same-site posts, only the signed-in person's own org, only open items, never by a viewer.
 * The decision is written to the approval and to the timeline; automations read it from GET /api/decisions.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  const session = await getSession();
  if (!session) return seeOther(req, "/login");
  if (!canDecide(session.role)) return seeOther(req, "/?done=viewer");

  const decision = parseDecision((await req.formData()).get("decision"));
  if (!decision) return new Response("decision must be approve or reject", { status: 400 });

  const { id } = await params;
  const now = nowIso();
  const row = await db()
    .prepare(
      `UPDATE approvals SET status = 'resolved', decision = ?3, decided_by = ?4, resolved_at = ?5
        WHERE id = ?1 AND org_id = ?2 AND status = 'open'
        RETURNING automation_id, subject_id, title, ref_url`,
    )
    .bind(id, session.org.id, decision, session.user.id, now)
    .first<{ automation_id: string; subject_id: string; title: string; ref_url: string | null }>();
  if (!row) return seeOther(req, "/?done=gone");

  await db().batch([
    db()
      .prepare(
        `INSERT INTO events (id, org_id, automation_id, type, subject_id, summary, ref_url, occurred_at, received_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)`,
      )
      .bind(newId(), session.org.id, row.automation_id, `approval.${decision}`, row.subject_id, decisionSummary(session.user.name, decision, row.title), row.ref_url, now),
    db().prepare("UPDATE automations SET last_event_at = ?2 WHERE id = ?1").bind(row.automation_id, now),
  ]);
  return seeOther(req, `/?done=${decision}`);
}

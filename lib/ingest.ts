import { db, nowIso } from "@/lib/db";
import { newId, sha256Hex } from "@/lib/crypto";
import { nameFromSlug, type IncomingEvent } from "@/lib/events";

/** The org an automation's key belongs to, or null for an unknown or revoked key. */
export async function orgForKey(key: string): Promise<string | null> {
  const row = await db()
    .prepare("SELECT org_id FROM api_keys WHERE key_hash = ?1 AND revoked_at IS NULL")
    .bind(await sha256Hex(key))
    .first<{ org_id: string }>();
  return row?.org_id ?? null;
}

/**
 * Stores one validated event for an org. Creates the automation the first time its slug is seen,
 * opens or closes approvals, and ignores a repeat of the same idempotency_key.
 * Returns "stored" or "duplicate".
 */
export async function storeEvent(orgId: string, e: IncomingEvent): Promise<"stored" | "duplicate"> {
  const d = db();
  const now = nowIso();

  if (e.idempotency_key) {
    const seen = await d
      .prepare("SELECT 1 FROM events WHERE org_id = ?1 AND idempotency_key = ?2")
      .bind(orgId, e.idempotency_key)
      .first();
    if (seen) return "duplicate";
  }

  await d
    .prepare(
      `INSERT INTO automations (id, org_id, slug, name, area, created_at, last_event_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT (org_id, slug) DO UPDATE SET
         last_event_at = MAX(COALESCE(automations.last_event_at, ''), excluded.last_event_at),
         area = COALESCE(automations.area, excluded.area)`,
    )
    .bind(newId(), orgId, e.automation.slug, e.automation.name ?? nameFromSlug(e.automation.slug), e.automation.area ?? null, now, e.occurred_at)
    .run();
  const automation = await d
    .prepare("SELECT id FROM automations WHERE org_id = ?1 AND slug = ?2")
    .bind(orgId, e.automation.slug)
    .first<{ id: string }>();
  if (!automation) throw new Error("automation upsert failed");

  const statements = [
    d
      .prepare(
        `INSERT INTO events (id, org_id, automation_id, type, subject_id, summary, ref_url, occurred_at, received_at, idempotency_key)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
      )
      .bind(newId(), orgId, automation.id, e.type, e.subject_id ?? null, e.summary, e.ref_url ?? null, e.occurred_at, now, e.idempotency_key ?? null),
  ];

  if (e.type === "approval.requested" && e.approval && e.subject_id) {
    statements.push(
      d
        .prepare(
          `INSERT INTO approvals (id, org_id, automation_id, subject_id, kind, title, detail, ref_url, status, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'open', ?9)
           ON CONFLICT (org_id, subject_id) DO UPDATE SET
             kind = excluded.kind, title = excluded.title, detail = excluded.detail, ref_url = excluded.ref_url,
             status = 'open', resolved_at = NULL, decision = NULL, decided_by = NULL`,
        )
        .bind(newId(), orgId, automation.id, e.subject_id, e.approval.kind, e.approval.title, e.approval.detail ?? null, e.ref_url ?? null, e.occurred_at),
    );
  }
  if (e.type === "approval.resolved" && e.subject_id) {
    statements.push(
      d
        .prepare("UPDATE approvals SET status = 'resolved', resolved_at = ?3 WHERE org_id = ?1 AND subject_id = ?2 AND status = 'open'")
        .bind(orgId, e.subject_id, e.occurred_at),
    );
  }

  await d.batch(statements);
  return "stored";
}

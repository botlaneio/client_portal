import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { orgForKey } from "@/lib/ingest";

export const dynamic = "force-dynamic";

const LIMIT = 100;

/**
 * Automations poll here for what the client decided on the dashboard.
 * Auth: `Authorization: Bearer <org API key>`. Query: `since` (ISO time, exclusive), optional `automation` (slug).
 * Returns decisions oldest first; pass the last `decided_at` back as `since` to page on.
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const orgId = key ? await orgForKey(key) : null;
  if (!orgId) return NextResponse.json({ error: "missing or unknown API key" }, { status: 401 });

  const url = new URL(req.url);
  const sinceParam = url.searchParams.get("since");
  const since = sinceParam ? Date.parse(sinceParam) : 0;
  if (Number.isNaN(since)) return NextResponse.json({ error: "since must be an ISO 8601 time" }, { status: 400 });
  const slug = url.searchParams.get("automation");

  const rows = await db()
    .prepare(
      `SELECT ap.subject_id, ap.kind, ap.decision, ap.resolved_at AS decided_at, a.slug AS automation, u.name AS decided_by
         FROM approvals ap
         JOIN automations a ON a.id = ap.automation_id
         LEFT JOIN users u ON u.id = ap.decided_by
        WHERE ap.org_id = ?1 AND ap.decision IS NOT NULL AND ap.resolved_at > ?2 AND (?3 IS NULL OR a.slug = ?3)
        ORDER BY ap.resolved_at
        LIMIT ${LIMIT}`,
    )
    .bind(orgId, new Date(since).toISOString(), slug)
    .all();
  return NextResponse.json({ decisions: rows.results, more: rows.results.length === LIMIT });
}

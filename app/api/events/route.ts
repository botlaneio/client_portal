import { NextResponse } from "next/server";
import { validateEvent } from "@/lib/events";
import { orgForKey, storeEvent } from "@/lib/ingest";

export const dynamic = "force-dynamic";

const MAX_BATCH = 50;
const MAX_BODY_BYTES = 256 * 1024;

/**
 * Automations report here. Auth: `Authorization: Bearer <org API key>`.
 * Body: one event object, or an array of up to 50. See README "Event API".
 * Each event is checked on its own; the response lists what happened to each, in order.
 */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const orgId = key ? await orgForKey(key) : null;
  if (!orgId) return NextResponse.json({ error: "missing or unknown API key" }, { status: 401 });

  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return NextResponse.json({ error: "body too large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "body must be JSON" }, { status: 400 });
  }
  const items = Array.isArray(body) ? body : [body];
  if (items.length === 0 || items.length > MAX_BATCH) return NextResponse.json({ error: `send 1 to ${MAX_BATCH} events` }, { status: 400 });

  const results: { status: "stored" | "duplicate" | "rejected"; error?: string }[] = [];
  for (const item of items) {
    const v = validateEvent(item);
    if (!v.ok) {
      results.push({ status: "rejected", error: v.error });
      continue;
    }
    try {
      results.push({ status: await storeEvent(orgId, v.event) });
    } catch (err) {
      // Two deliveries of the same idempotency_key at once: the unique index catches the second.
      if (String(err).includes("UNIQUE")) results.push({ status: "duplicate" });
      else throw err;
    }
  }
  const anyStored = results.some((r) => r.status !== "rejected");
  return NextResponse.json({ results }, { status: anyStored ? 200 : 422 });
}

import { consumeEmailLink } from "@/lib/auth/email-link";
import { createSession } from "@/lib/auth/session";
import { sameOrigin, seeOther } from "@/lib/http";
import { safeNextPath } from "@/lib/auth/oauth/claims";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  const form = await req.formData();
  const userId = await consumeEmailLink(String(form.get("token") ?? ""));
  if (!userId || !(await createSession(userId))) return seeOther(req, "/login?expired=1");
  return seeOther(req, safeNextPath(String(form.get("next") ?? "/")));
}

import { requestEmailLink } from "@/lib/auth/email-link";
import { sameOrigin, seeOther } from "@/lib/http";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  const form = await req.formData();
  await requestEmailLink(String(form.get("email") ?? ""));
  // Same answer whether or not the address has an account.
  return seeOther(req, "/login?sent=1");
}

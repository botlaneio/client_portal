import { requestEmailLink } from "@/lib/auth/email-link";
import { trustedOrigin, seeOther } from "@/lib/http";

export async function POST(req: Request) {
  // The website's branded /login form posts here too (see TRUSTED_ORIGINS).
  if (!trustedOrigin(req)) return new Response("Forbidden", { status: 403 });
  const form = await req.formData();
  await requestEmailLink(String(form.get("email") ?? ""), String(form.get("next") ?? "/"));
  // Same answer whether or not the address has an account.
  return seeOther(req, "/login?sent=1");
}

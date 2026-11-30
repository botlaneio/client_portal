import { destroySession } from "@/lib/auth/session";
import { sameOrigin, seeOther } from "@/lib/http";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  await destroySession();
  return seeOther(req, "/login");
}

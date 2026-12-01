import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/oauth/claims";
import { siteAuthUrl } from "@/lib/auth/site";
import { env } from "@/lib/db";

export const dynamic = "force-dynamic";

// The sign-in page lives on botlane.io (one page to maintain). This only forwards there, keeping
// ?sent / ?expired / ?error and ?next, or sends someone already signed in straight on.
export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  if (await getSession()) redirect(safeNextPath(Array.isArray(params.next) ? params.next[0] : params.next));
  redirect(siteAuthUrl(env().SITE_URL, "login", params));
}

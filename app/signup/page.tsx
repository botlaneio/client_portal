import { redirect } from "next/navigation";
import { siteAuthUrl } from "@/lib/auth/site";
import { env } from "@/lib/db";

export const dynamic = "force-dynamic";

// Sign-up (accepting an invitation) also lives on botlane.io.
export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirect(siteAuthUrl(env().SITE_URL, "signup", await searchParams));
}

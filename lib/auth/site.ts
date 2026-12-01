// botlane.io holds the only sign-in and sign-up pages. The portal's own /login and /signup just forward there,
// carrying the few messages the sign-in flow needs to show and the page the person was heading to.
import { safeNextPath } from "@/lib/auth/oauth/claims";

export const DEFAULT_SITE_URL = "https://botlane.io";

/** Query keys the website's sign-in card understands. Anything else is dropped. */
const FORWARDED = ["sent", "expired", "error"] as const;

export function siteAuthUrl(
  siteUrl: string | undefined,
  page: "login" | "signup",
  params: Record<string, string | string[] | undefined>,
): string {
  const base = (siteUrl || DEFAULT_SITE_URL).replace(/\/+$/, "");
  const url = new URL(`${base}/${page}`);
  for (const key of FORWARDED) {
    const v = params[key];
    const value = Array.isArray(v) ? v[0] : v;
    if (value && /^[a-z0-9_]{1,40}$/i.test(value)) url.searchParams.set(key, value);
  }
  const next = safeNextPath(Array.isArray(params.next) ? params.next[0] : params.next);
  if (next !== "/") url.searchParams.set("next", next);
  return url.toString();
}

/** "/login?next=/reports", or plain "/login" for the home page. */
export function loginPath(next: string): string {
  const safe = safeNextPath(next);
  return safe === "/" ? "/login" : `/login?next=${encodeURIComponent(safe)}`;
}

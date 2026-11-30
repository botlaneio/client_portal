import { NextResponse } from "next/server";

/** True when a form POST comes from this site (blocks cross-site form posts). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  return origin !== null && origin === new URL(req.url).origin;
}

/** The website's own sign-in pages (botlane.io, botlane.in) may post the email form here; nothing else may. */
export const TRUSTED_ORIGINS = [
  "https://botlane.io",
  "https://www.botlane.io",
  "https://botlane.in",
  "https://www.botlane.in",
];

/** Same origin, or one of the botLane website origins. Used only by the email-link request form. */
export function trustedOrigin(req: Request): boolean {
  if (sameOrigin(req)) return true;
  const origin = req.headers.get("origin");
  return origin !== null && TRUSTED_ORIGINS.includes(origin);
}

/** 303 redirect after a form POST, relative to the request's own origin. */
export function seeOther(req: Request, path: string): NextResponse {
  return NextResponse.redirect(new URL(path, req.url), 303);
}

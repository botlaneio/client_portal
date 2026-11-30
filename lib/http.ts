import { NextResponse } from "next/server";

/** True when a form POST comes from this site (blocks cross-site form posts). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  return origin !== null && origin === new URL(req.url).origin;
}

/** 303 redirect after a form POST, relative to the request's own origin. */
export function seeOther(req: Request, path: string): NextResponse {
  return NextResponse.redirect(new URL(path, req.url), 303);
}

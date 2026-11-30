// Start and finish a Google or Microsoft sign-in.
// Used by app/api/auth/{google,microsoft}/route.ts and their callback/route.ts.
import { generateCodeVerifier, generateState, decodeIdToken } from "arctic";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db, env } from "@/lib/db";
import { createSession } from "@/lib/auth/session";
import { identityFromClaims, safeNextPath, type Provider } from "./claims";
import { oauthClient, SCOPES, type OAuthEnv } from "./providers";
import { resolveUser } from "./accounts";

const FLOW_COOKIE = "bl_oauth";
const FLOW_PATH = "/api/auth";
const FLOW_TTL_SECONDS = 600;

type Flow = { p: Provider; s: string; v: string; n: string };

const oauthEnv = () => env() as CloudflareEnv & OAuthEnv;

function toLogin(req: Request, error: string) {
  return NextResponse.redirect(new URL(`/login?error=${error}`, req.url), 303);
}

export async function startOAuth(provider: Provider, req: Request) {
  const client = oauthClient(oauthEnv(), provider);
  if (!client) return toLogin(req, "provider_off");

  const state = generateState();
  const verifier = generateCodeVerifier();
  const flow: Flow = { p: provider, s: state, v: verifier, n: safeNextPath(new URL(req.url).searchParams.get("next")) };
  const url = client.createAuthorizationURL(state, verifier, SCOPES);
  url.searchParams.set("prompt", "select_account"); // people with several accounts can pick the right one

  // A short-lived httpOnly cookie holds what the callback checks. Lax so it survives the provider's redirect back.
  (await cookies()).set(FLOW_COOKIE, JSON.stringify(flow), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: FLOW_PATH,
    maxAge: FLOW_TTL_SECONDS,
  });
  return NextResponse.redirect(url, 302);
}

export async function finishOAuth(provider: Provider, req: Request) {
  const jar = await cookies();
  const raw = jar.get(FLOW_COOKIE)?.value;
  jar.delete({ name: FLOW_COOKIE, path: FLOW_PATH });

  const params = new URL(req.url).searchParams;
  if (params.get("error")) return toLogin(req, "cancelled");

  let flow: Flow | null = null;
  try {
    flow = raw ? (JSON.parse(raw) as Flow) : null;
  } catch {
    flow = null;
  }
  const code = params.get("code");
  const state = params.get("state");
  if (!flow || flow.p !== provider || !code || !state || state !== flow.s) return toLogin(req, "expired");

  const client = oauthClient(oauthEnv(), provider);
  if (!client) return toLogin(req, "provider_off");

  let claims: Record<string, unknown>;
  try {
    const tokens = await client.validateAuthorizationCode(code, flow.v);
    // The ID token came straight from the provider's token endpoint over TLS, so reading it without a
    // signature check is allowed (OpenID Connect Core 3.1.3.7).
    claims = decodeIdToken(tokens.idToken()) as Record<string, unknown>;
  } catch (err) {
    console.log(`[oauth] ${provider} code exchange failed: ${err instanceof Error ? err.message : String(err)}`);
    return toLogin(req, "oauth_failed");
  }

  const identity = identityFromClaims(provider, claims);
  if (!identity) return toLogin(req, "email_unverified");

  const result = await resolveUser(db(), identity);
  if (!result.ok || !(await createSession(result.userId))) return toLogin(req, "not_invited");

  return NextResponse.redirect(new URL(flow.n, req.url), 303);
}

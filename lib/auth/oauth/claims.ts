// Pure rules for turning an ID token's claims into a verified identity. No I/O, so it is unit tested.
export type Provider = "google" | "microsoft";

export type VerifiedIdentity = {
  provider: Provider;
  providerUserId: string;
  email: string; // lower-cased
  name: string | null;
};

// Personal Microsoft accounts (outlook.com, hotmail.com, live.com) all sign in through this tenant.
export const MICROSOFT_CONSUMER_TENANT = "9188040d-6c67-4c5b-b112-36a304b66dad";

type Claims = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.length > 0 ? v : null);

/**
 * Returns the identity only when the provider vouches for the email address.
 * An unverified email must never match an invite, or anyone could claim a client's address.
 */
export function identityFromClaims(provider: Provider, claims: Claims): VerifiedIdentity | null {
  const name = str(claims.name);

  if (provider === "google") {
    const sub = str(claims.sub);
    const email = str(claims.email);
    if (!sub || !email || claims.email_verified !== true) return null;
    return { provider, providerUserId: sub, email: email.toLowerCase(), name };
  }

  // Microsoft: the email claim is editable by tenant admins, so trust it only when
  // (a) it is a personal Microsoft account, whose sign-in name is a verified address, or
  // (b) the work tenant has proven it owns the email's domain (optional claim xms_edov = true).
  const tid = str(claims.tid);
  const oid = str(claims.oid);
  if (!tid || !oid) return null;
  const consumer = tid === MICROSOFT_CONSUMER_TENANT;
  const email = str(claims.email) ?? (consumer ? str(claims.preferred_username) : null);
  if (!email || !email.includes("@")) return null;
  const domainVerified = claims.xms_edov === true || claims.xms_edov === "1" || claims.xms_edov === 1;
  if (!consumer && !domainVerified) return null;
  return { provider, providerUserId: `${tid}:${oid}`, email: email.toLowerCase(), name };
}

/** Only same-site relative paths, so the sign-in flow can't be used as an open redirect. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/";
  return next;
}

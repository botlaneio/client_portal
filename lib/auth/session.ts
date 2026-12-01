import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { loginPath } from "@/lib/auth/site";
import { db, nowIso } from "@/lib/db";
import { randomToken, sha256Hex } from "@/lib/crypto";

export const SESSION_COOKIE = "bl_session";
const SESSION_DAYS = 30;

export type Role = "owner" | "member" | "viewer";

export type Session = {
  user: { id: string; email: string; name: string };
  org: { id: string; name: string; vertical: string; timezone: string; isDemo: boolean; teamNote: string | null; nextCheckin: string | null };
  role: Role;
};

/**
 * Starts a session for a user in one of their orgs and sets the cookie.
 * Used by every sign-in method (email link now, Google and Microsoft later).
 * With no orgId, the user's first membership is used. Returns false if the user has no membership.
 */
export async function createSession(userId: string, orgId?: string): Promise<boolean> {
  const membership = await db()
    .prepare(
      orgId
        ? "SELECT org_id FROM memberships WHERE user_id = ?1 AND org_id = ?2"
        : "SELECT org_id FROM memberships WHERE user_id = ?1 ORDER BY created_at LIMIT 1",
    )
    .bind(...(orgId ? [userId, orgId] : [userId]))
    .first<{ org_id: string }>();
  if (!membership) return false;

  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db()
    .prepare("INSERT INTO sessions (token_hash, user_id, org_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4, ?5)")
    .bind(await sha256Hex(token), userId, membership.org_id, expires.toISOString(), nowIso())
    .run();

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
  return true;
}

/** The signed-in person, their org and role, or null. */
export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = await db()
    .prepare(
      `SELECT u.id AS user_id, u.email, u.name AS user_name,
              o.id AS org_id, o.name AS org_name, o.vertical, o.timezone, o.is_demo, o.team_note, o.next_checkin,
              m.role
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         JOIN orgs o ON o.id = s.org_id
         JOIN memberships m ON m.user_id = s.user_id AND m.org_id = s.org_id
        WHERE s.token_hash = ?1 AND s.expires_at > ?2`,
    )
    .bind(await sha256Hex(token), nowIso())
    .first<Record<string, string | number | null>>();
  if (!row) return null;
  return {
    user: { id: String(row.user_id), email: String(row.email), name: String(row.user_name) },
    org: {
      id: String(row.org_id),
      name: String(row.org_name),
      vertical: String(row.vertical),
      timezone: String(row.timezone),
      isDemo: Number(row.is_demo) === 1,
      teamNote: (row.team_note as string | null) ?? null,
      nextCheckin: (row.next_checkin as string | null) ?? null,
    },
    role: row.role as Role,
  };
}

/** Like getSession, but sends anyone signed out to sign in, then back to `next` (the page they asked for). */
export async function requireSession(next = "/"): Promise<Session> {
  const session = await getSession();
  if (!session) redirect(loginPath(next));
  return session;
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db().prepare("DELETE FROM sessions WHERE token_hash = ?1").bind(await sha256Hex(token)).run();
  jar.delete(SESSION_COOKIE);
}

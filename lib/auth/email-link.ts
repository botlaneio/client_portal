import { db, env, nowIso } from "@/lib/db";
import { randomToken, sha256Hex } from "@/lib/crypto";
import { sendEmail } from "@/lib/email";
import { safeNextPath } from "@/lib/auth/oauth/claims";

const LINK_MINUTES = 15;
const MAX_LINKS_PER_HOUR = 5;

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Emails a one-time sign-in link, but only to someone who belongs to an org.
 * The caller always shows the same "check your email" message, so this never reveals who has an account.
 */
export async function requestEmailLink(rawEmail: string, next = "/"): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) return;

  const user = await db()
    .prepare("SELECT u.id, u.name FROM users u WHERE u.email = ?1 AND EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id)")
    .bind(email)
    .first<{ id: string; name: string }>();
  if (!user) return;

  const hourAgo = new Date(Date.now() - 36e5).toISOString();
  const recent = await db()
    .prepare("SELECT COUNT(*) AS n FROM login_tokens WHERE email = ?1 AND created_at > ?2")
    .bind(email, hourAgo)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_LINKS_PER_HOUR) return;

  const token = randomToken();
  await db()
    .prepare("INSERT INTO login_tokens (token_hash, email, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)")
    .bind(await sha256Hex(token), email, new Date(Date.now() + LINK_MINUTES * 6e4).toISOString(), nowIso())
    .run();

  const back = safeNextPath(next);
  const link = `${env().APP_URL}/auth/verify?token=${encodeURIComponent(token)}${back === "/" ? "" : `&next=${encodeURIComponent(back)}`}`;
  await sendEmail(
    email,
    "Your botLane sign-in link",
    `Hi ${user.name.split(" ")[0]},\n\nOpen this link to sign in to your botLane dashboard. It works once and expires in ${LINK_MINUTES} minutes.\n\n${link}\n\nIf you didn't ask for this, you can ignore this email.\n\nbotLane`,
  );
}

/** Uses up a sign-in link. Returns the user id, or null if the link is unknown, used or expired. */
export async function consumeEmailLink(token: string): Promise<string | null> {
  const hash = await sha256Hex(token);
  const now = nowIso();
  const claimed = await db()
    .prepare("UPDATE login_tokens SET used_at = ?2 WHERE token_hash = ?1 AND used_at IS NULL AND expires_at > ?2 RETURNING email")
    .bind(hash, now)
    .first<{ email: string }>();
  if (!claimed) return null;
  const user = await db().prepare("SELECT id FROM users WHERE email = ?1").bind(claimed.email).first<{ id: string }>();
  return user?.id ?? null;
}

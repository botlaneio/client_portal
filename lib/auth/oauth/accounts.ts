import type { VerifiedIdentity } from "./claims";

// Minimal D1 surface used here, so tests can pass a fake.
export type DB = {
  prepare(sql: string): {
    bind(...values: unknown[]): { first<T = unknown>(): Promise<T | null>; run(): Promise<unknown> };
  };
};

export type SignInResult = { ok: true; userId: string } | { ok: false; reason: "not_invited" };

/**
 * Invite-only: a provider identity signs in when it is already linked to a user, or when its
 * verified email belongs to a user who has at least one org membership. No self sign-up.
 */
export async function resolveUser(db: DB, id: VerifiedIdentity, now = new Date().toISOString()): Promise<SignInResult> {
  const linked = await db
    .prepare(
      `SELECT a.user_id AS user_id FROM oauth_accounts a
       WHERE a.provider = ? AND a.provider_user_id = ?
         AND EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = a.user_id)`
    )
    .bind(id.provider, id.providerUserId)
    .first<{ user_id: string }>();
  if (linked) {
    await db
      .prepare(`UPDATE oauth_accounts SET last_used_at = ? WHERE provider = ? AND provider_user_id = ?`)
      .bind(now, id.provider, id.providerUserId)
      .run();
    return { ok: true, userId: linked.user_id };
  }

  const invited = await db
    .prepare(
      `SELECT u.id AS id FROM users u
       WHERE u.email = ?
         AND EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id)`
    )
    .bind(id.email)
    .first<{ id: string }>();
  if (!invited) return { ok: false, reason: "not_invited" };

  await db
    .prepare(
      `INSERT INTO oauth_accounts (provider, provider_user_id, user_id, email_at_link, created_at, last_used_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (provider, provider_user_id)
       DO UPDATE SET user_id = excluded.user_id, email_at_link = excluded.email_at_link, last_used_at = excluded.last_used_at`
    )
    .bind(id.provider, id.providerUserId, invited.id, id.email, now, now)
    .run();
  return { ok: true, userId: invited.id };
}

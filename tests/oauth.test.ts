import { describe, expect, it } from "vitest";
import { identityFromClaims, safeNextPath, MICROSOFT_CONSUMER_TENANT } from "@/lib/auth/oauth/claims";
import { resolveUser, type DB } from "@/lib/auth/oauth/accounts";

describe("identityFromClaims: Google", () => {
  it("accepts a verified email and lower-cases it", () => {
    expect(identityFromClaims("google", { sub: "123", email: "Ana@Acme.com", email_verified: true, name: "Ana" }))
      .toEqual({ provider: "google", providerUserId: "123", email: "ana@acme.com", name: "Ana" });
  });
  it("rejects an unverified email", () => {
    expect(identityFromClaims("google", { sub: "123", email: "ana@acme.com", email_verified: false })).toBeNull();
    expect(identityFromClaims("google", { sub: "123", email: "ana@acme.com" })).toBeNull();
  });
});

describe("identityFromClaims: Microsoft", () => {
  const work = { tid: "tenant-1", oid: "obj-1", email: "Raj@Factory.in" };
  it("rejects a work account without a domain-verified email", () => {
    expect(identityFromClaims("microsoft", work)).toBeNull();
  });
  it("accepts a work account when xms_edov is true", () => {
    expect(identityFromClaims("microsoft", { ...work, xms_edov: true })?.email).toBe("raj@factory.in");
    expect(identityFromClaims("microsoft", { ...work, xms_edov: true })?.providerUserId).toBe("tenant-1:obj-1");
  });
  it("accepts a personal account using preferred_username", () => {
    const id = identityFromClaims("microsoft", { tid: MICROSOFT_CONSUMER_TENANT, oid: "o", preferred_username: "a@outlook.com" });
    expect(id?.email).toBe("a@outlook.com");
  });
  it("never uses preferred_username for a work account", () => {
    expect(identityFromClaims("microsoft", { tid: "t", oid: "o", preferred_username: "boss@client.com", xms_edov: true })).toBeNull();
  });
});

describe("safeNextPath", () => {
  it.each([
    [null, "/"], ["/today", "/today"], ["//evil.com", "/"], ["https://evil.com", "/"], ["/\\evil.com", "/"],
  ])("%s -> %s", (input, out) => expect(safeNextPath(input as string | null)).toBe(out));
});

// A tiny fake of the three queries resolveUser runs.
function fakeDb(state: { links: Record<string, string>; users: Record<string, string>; members: Set<string> }): DB {
  return {
    prepare(sql: string) {
      return {
        bind(...v: unknown[]) {
          return {
            async first<T>() {
              if (sql.includes("FROM oauth_accounts")) {
                const uid = state.links[`${v[0]}|${v[1]}`];
                return (uid && state.members.has(uid) ? { user_id: uid } : null) as T | null;
              }
              const uid = state.users[v[0] as string];
              return (uid && state.members.has(uid) ? { id: uid } : null) as T | null;
            },
            async run() {
              if (sql.startsWith("INSERT")) state.links[`${v[0]}|${v[1]}`] = v[2] as string;
              return {};
            },
          };
        },
      };
    },
  };
}

describe("resolveUser", () => {
  const id = { provider: "google" as const, providerUserId: "g1", email: "ana@acme.com", name: null };
  it("refuses an email that was never invited", async () => {
    const db = fakeDb({ links: {}, users: {}, members: new Set() });
    expect(await resolveUser(db, id)).toEqual({ ok: false, reason: "not_invited" });
  });
  it("refuses a user with no org membership", async () => {
    const db = fakeDb({ links: {}, users: { "ana@acme.com": "u1" }, members: new Set() });
    expect(await resolveUser(db, id)).toEqual({ ok: false, reason: "not_invited" });
  });
  it("links an invited user on first sign-in, then finds them by provider id", async () => {
    const state = { links: {} as Record<string, string>, users: { "ana@acme.com": "u1" }, members: new Set(["u1"]) };
    const db = fakeDb(state);
    expect(await resolveUser(db, id)).toEqual({ ok: true, userId: "u1" });
    expect(state.links["google|g1"]).toBe("u1");
    expect(await resolveUser(db, { ...id, email: "changed@acme.com" })).toEqual({ ok: true, userId: "u1" });
  });
  it("stops working once the user is removed from every org", async () => {
    const db = fakeDb({ links: { "google|g1": "u1" }, users: { "ana@acme.com": "u1" }, members: new Set() });
    expect(await resolveUser(db, id)).toEqual({ ok: false, reason: "not_invited" });
  });
});

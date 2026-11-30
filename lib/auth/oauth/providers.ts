import { Google, MicrosoftEntraId } from "arctic";
import type { Provider } from "./claims";

export type OAuthEnv = {
  APP_URL: string; // https://app.botlane.io live; http://localhost:3000 in .dev.vars
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  MICROSOFT_CLIENT_ID?: string;
  MICROSOFT_CLIENT_SECRET?: string;
};

export const SCOPES = ["openid", "email", "profile"];

export function callbackUrl(env: OAuthEnv, provider: Provider) {
  return `${env.APP_URL.replace(/\/$/, "")}/api/auth/${provider}/callback`;
}

/** Which buttons to show: a provider is on only when both its id and secret are set. */
export function enabledProviders(env: OAuthEnv): Provider[] {
  const on: Provider[] = [];
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) on.push("google");
  if (env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET) on.push("microsoft");
  return on;
}

export function oauthClient(env: OAuthEnv, provider: Provider) {
  if (!enabledProviders(env).includes(provider)) return null;
  if (provider === "google") {
    return new Google(env.GOOGLE_CLIENT_ID!, env.GOOGLE_CLIENT_SECRET!, callbackUrl(env, "google"));
  }
  // "common" accepts both work/school and personal Microsoft accounts.
  return new MicrosoftEntraId("common", env.MICROSOFT_CLIENT_ID!, env.MICROSOFT_CLIENT_SECRET!, callbackUrl(env, "microsoft"));
}

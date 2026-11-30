# Google and Microsoft sign-in for the client portal

Clients can sign in with Google or Microsoft as well as the one-time email link. It is invite-only: the
account's verified email must belong to someone already invited to a client org, so nobody can sign
themselves up, and each person only ever sees their own company's data.

The examples use `https://app.botlane.io`. If the portal ends up on another address, use that instead.

## 1. Google (about 5 minutes)

1. Open https://console.cloud.google.com and create a project called **botLane Portal** (top bar, project picker, New project).
2. Go to **Google Auth Platform → Branding**. App name `botLane`, support email `admin@botlane.io`, logo the navy orb,
   home page `https://botlane.io`, privacy `https://botlane.io/privacy`, terms `https://botlane.io/terms`,
   authorised domain `botlane.io`.
3. **Audience**: choose **External**, then **Publish app** (only the basic email/profile scopes are used, so Google
   doesn't need to review it).
4. **Clients → Create client**: type **Web application**, name `Client portal`.
   - Authorised JavaScript origins: `https://app.botlane.io`, `http://localhost:8787` and `http://localhost:3000`
   - Authorised redirect URIs: `https://app.botlane.io/api/auth/google/callback`, `http://localhost:8787/api/auth/google/callback` and `http://localhost:3000/api/auth/google/callback`
5. Copy the **Client ID** and **Client secret**.

## 2. Microsoft (about 5 minutes)

1. Open https://entra.microsoft.com, sign in with any Microsoft account, then **App registrations → New registration**.
   - Name `botLane client portal`
   - Supported account types: **Accounts in any organizational directory and personal Microsoft accounts**
   - Redirect URI: platform **Web**, `https://app.botlane.io/api/auth/microsoft/callback`
2. In the new app, **Authentication → Add URI** `http://localhost:8787/api/auth/microsoft/callback` and `http://localhost:3000/api/auth/microsoft/callback`, then Save.
3. **Token configuration → Add optional claim → ID** and tick `email` and `xms_edov`. Accept the prompt to add
   the Microsoft Graph email permission. (`xms_edov` tells us the company really owns its email domain; without it,
   work accounts are refused for safety. Personal Outlook/Hotmail accounts work either way.)
4. **Certificates & secrets → New client secret**, 24 months. Copy the **Value** straight away (it's shown once).
   Put a reminder in the calendar to renew it before it expires.
5. From **Overview**, copy the **Application (client) ID**.

## 3. Give the keys to the portal

In the portal folder (secrets are never committed):

```
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put MICROSOFT_CLIENT_ID
npx wrangler secret put MICROSOFT_CLIENT_SECRET
```

For local testing, put the same four lines (`NAME=value`) to `.dev.vars` (copied from `.dev.vars.example`).
`APP_URL` is a normal var in `wrangler.jsonc` for the live site (`https://app.botlane.io`).
A button only appears once both its ID and secret are set, so you can turn on one provider at a time.

## How it works (for reference)

- `/api/auth/google` and `/api/auth/microsoft` start sign-in (PKCE + state in a 10-minute httpOnly cookie).
- The callback checks the state, swaps the code for an ID token and reads the email only if the provider says it's verified.
- `oauth_accounts` links the provider identity to the invited user the first time; after that they're found by
  provider ID even if their email changes. Removing someone from every org stops their sign-in immediately.
- Then the normal portal session is created, the same as after an email link.

Files: `migrations/0002_oauth.sql`, `lib/auth/oauth/*`, `app/api/auth/{google,microsoft}/…`,
`components/oauth-buttons.tsx`, `tests/oauth.test.ts`.

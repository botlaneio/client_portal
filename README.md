# botLane client portal

The dashboard botLane's clients sign in to. Phase 1: a read-only **Today** screen showing what needs the client and what their automations did, fed by an event API that every automation reports to.

Plan: https://claude.ai/artifact/TaH3WPzz9UU3mEbehHijr1 · Designs: https://claude.ai/artifact/YSgk5oiQffc8HhM1Kts7iL (row D, D1 "Briefing")

Built like botlane.io: Next.js 16 on OpenNext for Cloudflare Workers, with a D1 database. It is a separate Worker (`botlane-portal`), so the website is never touched.

## What's in phase 1

| Part | Where |
| --- | --- |
| Today screen (headline, numbers, Waiting on you, What ran today, team note) | `app/page.tsx`, numbers in `lib/today.ts` |
| Email-link sign-in, invite only, no passwords | `lib/auth/email-link.ts`, `app/login`, `app/auth/verify`, `app/api/auth/*` |
| Sessions (`createSession`, `getSession`, `requireSession`) | `lib/auth/session.ts` |
| Event API for automations | `app/api/events/route.ts`, `lib/events.ts`, `lib/ingest.ts` |
| Database | `migrations/0001_init.sql` |
| Demo client and a new-client script | `scripts/seed-demo.mjs`, `scripts/new-client.mjs` |
| Tests | `tests/` (`npm test`) |

Automations and Reports tabs are placeholders until phase 3. Approving from the dashboard comes in phase 2; for now each item's **Open** button links to where it lives.

Rules the code follows: every number comes from events; the median first reply only shows once 5 enquiries in 7 days have a reply; demo orgs show a **Demo** badge; every query is filtered by the signed-in person's org.

## Run it locally

```bash
npm install
cp .dev.vars.example .dev.vars          # APP_URL=http://localhost:8787 for the preview below
npm run db:migrate:local
npm run db:seed:local                   # demo client "Northfield Fabrication", demo@botlane.io
npm run preview                         # builds and serves the Worker on http://localhost:8787
```

The only sign-in and sign-up pages are on the website (botlane.io/login and /signup, set by `SITE_URL`); the portal's `/login` and `/signup` forward there, keeping `?sent`, `?expired`, `?error` and `?next`. To sign in locally, ask for a link directly: `curl -i -X POST -H 'Origin: http://localhost:8787' -d email=demo@botlane.io http://localhost:8787/api/auth/request`.

`npm run dev` also works (http://localhost:3000; set `APP_URL=http://localhost:3000` in `.dev.vars`).

## Put it live (needs Solo's go-ahead)

1. Create a GitHub repo (suggested `botlaneio/client_portal`) and push this folder.
2. `npx wrangler d1 create botlane-portal`, then paste the printed `database_id` into `wrangler.jsonc`.
3. `npm run db:migrate:remote`
4. Sign-in emails: create a Resend account, verify the botlane.io domain, then `npx wrangler secret put RESEND_API_KEY`. Change `EMAIL_FROM` in `wrangler.jsonc` if you want another sender.
5. Optional, Google and Microsoft sign-in: create the two OAuth apps with [docs/oauth-setup.md](docs/oauth-setup.md), then `npx wrangler secret put` each of `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`. Skip it and only the email link shows. If the portal's address isn't app.botlane.io, change `APP_URL` and the callback URLs to match.
6. `npm run deploy` (first deploy lands on the workers.dev address only).
7. Add the first client (prints SQL and their API key once):
   ```bash
   node scripts/new-client.mjs --name "Acme Ltd" --vertical manufacturing --tz America/Chicago \
     --owner-email jo@acme.com --owner-name "Jo Smith" > /tmp/acme.sql
   npx wrangler d1 execute DB --remote --file=/tmp/acme.sql
   ```
8. Live: the `app.botlane.io` route is on in `wrangler.jsonc`, and the repo is connected to Cloudflare Workers Builds (build `npx opennextjs-cloudflare build`, deploy `npx opennextjs-cloudflare deploy`). Every push to `main` deploys.

Never run `db:seed:local` against the live database.

## Event API

Automations post here. One event or an array of up to 50.

```
POST https://app.botlane.io/api/events
Authorization: Bearer <the client's API key>
Content-Type: application/json
```

| Field | Required | Notes |
| --- | --- | --- |
| `type` | yes | `noun.verb`. Used by the dashboard: `enquiry.received`, `reply.sent`, `followup.sent`, `approval.requested`, `approval.resolved`, `run.completed`, `run.failed`. Any other `noun.verb` shows in the timeline. |
| `automation.slug` | yes | lower-case, digits, dashes. The automation is created the first time a slug is seen. |
| `automation.name`, `automation.area` | no | area is one of the six solution areas: `customer_acquisition`, `ai_front_office`, `business_operations`, `financial_administration`, `customer_experience`, `business_intelligence` |
| `summary` | yes | one plain line the client reads, up to 280 characters. No patient details for clinics. |
| `occurred_at` | no | ISO time; defaults to now; up to 30 days old |
| `subject_id` | for approvals and replies | ties an enquiry to its reply, and an approval request to its resolution |
| `ref_url` | no | https link to the record (CRM, invoice, quote) |
| `idempotency_key` | recommended | a retry with the same key is stored once |
| `approval` | with `approval.requested` | `{ "kind": "quote" \| "invoice" \| "handoff" \| "other", "title": "...", "detail": "..." }` |

Example:

```bash
curl -X POST https://app.botlane.io/api/events \
  -H "Authorization: Bearer $PORTAL_KEY" -H "Content-Type: application/json" \
  -d '{"type":"approval.requested","automation":{"slug":"rfq-to-quote","area":"business_operations"},
       "summary":"Quote Q-1042 drafted for Hallam Engineering","subject_id":"quote-Q-1042",
       "ref_url":"https://ops.botlane.io/","idempotency_key":"q-1042-request",
       "approval":{"kind":"quote","title":"Approve quote Q-1042 for Hallam Engineering","detail":"200 brackets, $4,860"}}'
```

Response: `{"results":[{"status":"stored" | "duplicate" | "rejected", "error"?: "..."}]}`. 401 for a bad key, 422 when every event was rejected.

## Decisions API

When the client presses Approve or Reject on Today, the approval is closed with that decision and a line goes on the timeline (`approval.approved` or `approval.rejected`). The automation that asked reads it here:

```
GET https://app.botlane.io/api/decisions?since=2026-11-30T00:00:00Z&automation=rfq-to-quote
Authorization: Bearer <the client's API key>
```

`since` (exclusive) and `automation` are optional. Response, oldest first, up to 100 at a time (`more: true` means pass the last `decided_at` back as `since`):

```json
{"decisions":[{"subject_id":"quote-Q-1042","kind":"quote","decision":"approved","decided_at":"2026-11-30T23:56:41.494Z","automation":"rfq-to-quote","decided_by":"Priya Shah"}],"more":false}
```

Viewers can see Today but not decide. If the automation asks again with the same `subject_id`, the item reopens and the old decision is cleared.

## Demo data

The live database holds only the labelled demo client (Northfield Fabrication). `npm run db:demo:remote` (or `:local`) replaces its automations, events and approvals with six fresh weeks of activity, relative to now, and leaves its people and sign-ins alone. Run it again whenever the demo looks stale.

## Defaults chosen in phase 1 (change any of them)

- Address `app.botlane.io`, one portal for US and India clients.
- Sign-in emails through Resend. Google and Microsoft sign-in are being added as a separate module (`lib/auth/oauth`), using `createSession` from `lib/auth/session.ts`.
- Clients are invited by botLane (no self sign-up). Sign-in links last 15 minutes, work once, at most 5 an hour per address. Sessions last 30 days.
- The email link opens a page with a **Sign in** button, so email security scanners that open links can't use them up.
- New orgs default to the `America/Denver` time zone unless given one.

# Outreach setup: handover notes (2026-12-01)

Status at 21:46 UTC on 2026-12-01. Customer acquisition is the current priority. These notes record where the cold-outreach mailbox setup stands, so the next session can pick it up without asking again.

Evaluation doc (licence, risks, pilot plan): https://claude.ai/artifact/L4vwSh63MwkZvgiWXzkZdU

## Decisions made

- **Tool:** Sellbird (formerly Harvey), github.com/ethanplusai/sellbird. It is licensed AGPL-3.0 from v0.4.0 on, so it is for botLane's internal use only and must never be resold or packaged.
- **Pilot:** US manufacturers only. Manual approval stays on, 10 to 20 emails a day, with webhooks into the Comp AI CRM.
- **Sending domains:** getbotlane.com, trybotlane.com and usebotlane.com. Never send cold email from botlane.io.
- **Mail provider:** the existing Google Workspace, whose primary domain is botlane.io. Microsoft 365 was dropped because Solo is locked out of its MFA. On 2026-12-01 Solo chose to move all three domains to Google.
- **Registrar and DNS:** all three domains are registered at Cloudflare (2026-08-27, renewing 2027-08-27). DNS is in the Cloudflare account Admin@botlane.io. They are not at Hostinger.

## Progress

| Domain | Added to Google | Verified | MX to Google | SPF to Google | DKIM | Mailbox |
|---|---|---|---|---|---|---|
| getbotlane.com | Yes | Yes ("Gmail is activated") | Yes, `smtp.google.com` priority 1 | Yes, `v=spf1 include:_spf.google.com ~all` | Not yet | Not created |
| trybotlane.com | Yes, verification pending | TXT added in Cloudflare; still needs "Confirm" in Google | **No, still Microsoft** | **No, still Microsoft** | Not yet | Not created |
| usebotlane.com | Not started | No | No (Microsoft) | No (Microsoft) | No | No |

The verification TXT values are in Cloudflare on each domain (`google-site-verification=...`).

## Remaining steps

1. **trybotlane.com:**
   - In Google Admin, go to Domains, then Manage domains, and finish verification. Re-open the setup and click Confirm.
   - In Cloudflare, edit the MX record to `smtp.google.com` with priority 1.
   - Edit the SPF TXT record to `v=spf1 include:_spf.google.com ~all`.
2. **usebotlane.com:** do the same as for getbotlane.
   - Add it as a **Secondary domain**. Choose "Verify domain only", then "Other verification options", then the "OTHER" host, so Google shows a TXT record.
   - Add that TXT at `@` in Cloudflare and click Confirm.
   - Then switch MX and SPF as above.
3. **DKIM, all three domains:**
   - In Google Admin, go to Apps, then Google Workspace, then Gmail, then Authenticate email.
   - Pick the domain and generate a 2048-bit key.
   - Add the TXT record at `google._domainkey` in Cloudflare.
   - About an hour later, click Start authentication.
4. **Clean up the leftover Microsoft records** on each domain once Google mail works: `autodiscover` CNAME, `selector1._domainkey` and `selector2._domainkey` CNAMEs. They do nothing now.
5. **DMARC:** already `v=DMARC1; p=none; fo=1` on getbotlane and trybotlane. Add `rua=mailto:<mailbox>` later, and tighten the policy to `quarantine` after a few weeks.
6. **Mailboxes:** create a user such as outreach@getbotlane.com. **Each new user adds a Workspace licence of roughly $7 a month, so get Solo's OK first.**
7. **Warm-up:** put each mailbox on a warm-up service, such as TrulyInbox, for 2 to 4 weeks before any real sending.
8. **Sellbird**, on Solo's computer, during warm-up:
   - Set up the `gmail` provider: a Google Cloud project with the Gmail API enabled, and a Desktop OAuth client. Put GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in `.env`, then run `sellbird gmail auth`.
   - Run `sellbird train https://botlane.io`.
   - Set `compliance.postal_address` to the Sheridan, WY address.

## Microsoft records before the switch (for rollback)

Each domain followed this pattern, shown for getbotlane:

- MX `getbotlane-com.mail.protection.outlook.com`, priority 0
- TXT `v=spf1 include:spf.protection.outlook.com -all`
- CNAME `selector1._domainkey` → `selector1-getbotlane-com._domainkey.vedantaventures.y-v1.dkim.mail.microsoft` (selector2 is the same)
- CNAME `autodiscover` → `autodiscover.outlook.com`

## Notes for the next session

- Google Admin and Cloudflare are open in Solo's Chrome, both signed in. Claude cannot type passwords, so Solo signs in.
- The Google domain-setup wizard runs on workspace.google.com, which needs its own Chrome permission. Approve that site as well as admin.google.com.

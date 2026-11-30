import { env } from "@/lib/db";

/**
 * Sends a plain transactional email through Resend (https://resend.com) when RESEND_API_KEY is set.
 * Without a key, the message is written to the log instead, which is how local development works.
 */
export async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  const { RESEND_API_KEY, EMAIL_FROM } = env() as CloudflareEnv & { RESEND_API_KEY?: string };
  if (!RESEND_API_KEY) {
    console.log(`[email not sent: no RESEND_API_KEY] to=${to} subject="${subject}"\n${text}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: EMAIL_FROM, to, subject, text }),
  });
  if (!res.ok) console.error(`Email to ${to} failed: ${res.status} ${await res.text()}`);
}

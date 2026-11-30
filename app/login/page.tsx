import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { getSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (await getSession()) redirect("/");
  const params = await searchParams;
  return (
    <main className="auth">
      <div className="auth-card">
        <Logo size={34} />
        <h1 className="auth-title">Sign in to your dashboard</h1>
        {params.sent ? (
          <p className="auth-text" role="status">
            If that address belongs to a botLane client, a sign-in link is on its way. It works once and expires in 15 minutes.
          </p>
        ) : (
          <>
            {params.expired && (
              <p className="auth-alert" role="alert">
                That sign-in link has expired or was already used. Ask for a new one below.
              </p>
            )}
            <p className="auth-text">Enter your work email and we&apos;ll send you a one-time sign-in link. No password needed.</p>
            <form action="/api/auth/request" method="post" className="auth-form">
              <label htmlFor="email" className="label">Work email</label>
              <input id="email" name="email" type="email" required autoComplete="email" className="input" />
              <button type="submit" className="button button-primary button-block">Email me a sign-in link</button>
            </form>
          </>
        )}
        <p className="auth-foot">Access is by invitation from botLane.</p>
      </div>
    </main>
  );
}

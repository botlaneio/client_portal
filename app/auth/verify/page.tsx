import type { Metadata } from "next";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Finish signing in" };

// The email link opens this page; signing in needs a click. Email security scanners
// open links automatically, and a link that signed in on GET would be used up before the person clicked it.
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <main className="auth">
      <div className="auth-card">
        <Logo size={34} />
        <h1 className="auth-title">Finish signing in</h1>
        <form action="/api/auth/verify" method="post" className="auth-form">
          <input type="hidden" name="token" value={token ?? ""} />
          <button type="submit" className="button button-primary button-block">Sign in to botLane</button>
        </form>
      </div>
    </main>
  );
}

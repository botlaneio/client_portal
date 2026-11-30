import Link from "next/link";
import { Logo } from "@/components/logo";
import type { Session } from "@/lib/auth/session";

const TABS = [
  { href: "/", label: "Today" },
  { href: "/automations", label: "Automations" },
  { href: "/reports", label: "Reports" },
] as const;

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
}

export function AppHeader({ session, current }: { session: Session; current: (typeof TABS)[number]["href"] }) {
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <Link href="/" className="brand" aria-label="botLane, Today">
          <Logo />
        </Link>
        {session.org.isDemo && <span className="demo-badge">Demo</span>}
        <nav aria-label="Dashboard" className="tabs">
          {TABS.map((t) => (
            <Link key={t.href} href={t.href} className="tab" aria-current={t.href === current ? "page" : undefined}>
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="account">
          <span className="avatar" title={`${session.user.name}, ${session.org.name}`} aria-hidden="true">
            {initials(session.user.name)}
          </span>
          <form action="/api/auth/logout" method="post">
            <button type="submit" className="link-button">Sign out</button>
          </form>
        </div>
      </div>
    </header>
  );
}

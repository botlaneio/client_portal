import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { requireSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Automations" };

export default async function AutomationsPage() {
  const session = await requireSession();
  return (
    <>
      <AppHeader session={session} current="/automations" />
      <main className="page">
        <div className="intro">
          <h1 className="headline">Automations</h1>
          <p className="subline">Every automation, grouped by area, with its health and run log, is coming in a later update.</p>
        </div>
      </main>
    </>
  );
}

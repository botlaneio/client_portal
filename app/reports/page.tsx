import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { requireSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  const session = await requireSession();
  return (
    <>
      <AppHeader session={session} current="/reports" />
      <main className="page">
        <div className="intro">
          <h1 className="headline">Reports</h1>
          <p className="subline">Your weekly report will appear here every Monday, starting in a later update.</p>
        </div>
      </main>
    </>
  );
}

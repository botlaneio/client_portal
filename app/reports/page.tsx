import type { Metadata } from "next";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { buildReports, type ReportApprovalRow, type ReportAutomationRow, type ReportEventRow } from "@/lib/reports";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireSession("/reports");
  const { week } = await searchParams;
  const since = new Date(Date.now() - 44 * 864e5).toISOString();

  const [events, approvals, automations] = await Promise.all([
    db()
      .prepare("SELECT type, subject_id, occurred_at, automation_id FROM events WHERE org_id = ?1 AND occurred_at >= ?2 LIMIT 20000")
      .bind(session.org.id, since)
      .all<ReportEventRow>(),
    db()
      .prepare("SELECT created_at, resolved_at, decision FROM approvals WHERE org_id = ?1 AND (created_at >= ?2 OR resolved_at >= ?2)")
      .bind(session.org.id, since)
      .all<ReportApprovalRow>(),
    db().prepare("SELECT id, name FROM automations WHERE org_id = ?1").bind(session.org.id).all<ReportAutomationRow>(),
  ]);

  const view = buildReports({
    now: new Date(),
    timezone: session.org.timezone,
    events: events.results,
    approvals: approvals.results,
    automations: automations.results,
    week,
  });
  const r = view.selected;

  return (
    <>
      <AppHeader session={session} current="/reports" />
      <main className="page">
        <div className="intro">
          <h1 className="headline">Reports</h1>
          <p className="subline">
            {r ? `Week of ${r.label}: ${r.headline}` : "Your first weekly report appears here on the Monday after your automations start reporting."}
          </p>
        </div>

        {view.weeks.length > 1 && (
          <nav aria-label="Weeks" className="weeks">
            {view.weeks.map((w) => (
              <Link key={w.start} href={`/reports?week=${w.start}`} className="week-link" aria-current={w.start === r?.start ? "page" : undefined}>
                {w.label}
              </Link>
            ))}
          </nav>
        )}

        {r && (
          <>
            <section aria-labelledby="numbers-h">
              <h2 id="numbers-h" className="section-title">
                The week in numbers
              </h2>
              <table className="metrics">
                <thead>
                  <tr>
                    <th scope="col">Measure</th>
                    <th scope="col" className="num">
                      This week
                    </th>
                    <th scope="col" className="num">
                      Week before
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {r.metrics.map((m) => (
                    <tr key={m.key}>
                      <th scope="row">{m.label}</th>
                      <td className="num">
                        {m.value}
                        {m.delta.text && (
                          <>
                            <br />
                            <span className={`delta ${m.delta.direction === "better" ? "delta-up" : m.delta.direction === "worse" ? "delta-down" : ""}`}>{m.delta.text}</span>
                          </>
                        )}
                      </td>
                      <td className="num">{m.previous}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {r.highlights.length > 0 && (
              <section aria-labelledby="notes-h">
                <h2 id="notes-h" className="section-title">
                  Worth knowing
                </h2>
                <ul className="highlights">
                  {r.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </section>
            )}

            {r.byAutomation.length > 0 && (
              <section aria-labelledby="by-auto-h">
                <h2 id="by-auto-h" className="section-title">
                  By automation
                </h2>
                <table className="metrics">
                  <thead>
                    <tr>
                      <th scope="col">Automation</th>
                      <th scope="col" className="num">
                        Events
                      </th>
                      <th scope="col" className="num">
                        Failed
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.byAutomation.map((a) => (
                      <tr key={a.name}>
                        <th scope="row">{a.name}</th>
                        <td className="num">{a.events}</td>
                        <td className="num">{a.failures}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}

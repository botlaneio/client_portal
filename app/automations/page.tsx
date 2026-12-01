import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { buildAutomations, type AutomationEventRow, type AutomationRow } from "@/lib/automations";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Automations" };

export default async function AutomationsPage() {
  const session = await requireSession("/automations");
  const since = new Date(Date.now() - 30 * 864e5).toISOString();

  const [automations, events] = await Promise.all([
    db()
      .prepare("SELECT id, slug, name, area, status, last_event_at FROM automations WHERE org_id = ?1")
      .bind(session.org.id)
      .all<AutomationRow>(),
    db()
      .prepare(
        `SELECT id, automation_id, type, summary, ref_url, occurred_at FROM events
          WHERE org_id = ?1 AND occurred_at >= ?2
          ORDER BY occurred_at DESC
          LIMIT 3000`,
      )
      .bind(session.org.id, since)
      .all<AutomationEventRow>(),
  ]);

  const view = buildAutomations({ now: new Date(), timezone: session.org.timezone, automations: automations.results, events: events.results });

  return (
    <>
      <AppHeader session={session} current="/automations" />
      <main className="page">
        <div className="intro">
          <h1 className="headline">Automations</h1>
          <p className="subline">{view.summary}</p>
        </div>

        {view.groups.map((g) => (
          <section key={g.area} aria-labelledby={`area-${g.area}`} className="area">
            <h2 id={`area-${g.area}`} className="section-title">
              {g.label}
            </h2>
            <ul className="autos">
              {g.automations.map((a) => (
                <li key={a.id} className="auto">
                  <div className="auto-head">
                    <div className="auto-main">
                      <span className="item-title">{a.name}</span>
                      <span className="item-meta">
                        Last activity {a.lastActivity} · {a.activity7d} {a.activity7d === 1 ? "event" : "events"} this week
                        {a.failures7d > 0 && ` · ${a.failures7d} failed`}
                      </span>
                    </div>
                    <span className={`health health-${a.health}`}>{a.healthLabel}</span>
                  </div>
                  {a.log.length > 0 && (
                    <details className="runlog">
                      <summary>Recent activity</summary>
                      <ol className="timeline">
                        {a.log.map((r) => (
                          <li key={r.id} className="tl">
                            <time className="tl-time tl-time-wide">{r.when}</time>
                            <span className={`dot dot-${r.tone} tl-dot`} aria-hidden="true" />
                            {r.ref_url ? (
                              <a href={r.ref_url} target="_blank" rel="noopener noreferrer" className="tl-text">
                                {r.summary}
                              </a>
                            ) : (
                              <span className={r.failed ? "tl-text tl-failed" : "tl-text"}>{r.summary}</span>
                            )}
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}

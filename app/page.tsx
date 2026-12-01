import type { Metadata } from "next";
import { Check, ExternalLink, X } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { buildToday, type ApprovalRow, type EventRow } from "@/lib/today";
import { canDecide, decisionLabels, doneNotice } from "@/lib/decisions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Today" };

export default async function TodayPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireSession();
  const notice = doneNotice((await searchParams).done);
  const mayDecide = canDecide(session.role);
  const since = new Date(Date.now() - 8 * 864e5).toISOString();

  const [approvals, events] = await Promise.all([
    db()
      .prepare(
        `SELECT ap.id, ap.kind, ap.title, ap.detail, ap.ref_url, ap.created_at, a.name AS automation_name
           FROM approvals ap JOIN automations a ON a.id = ap.automation_id
          WHERE ap.org_id = ?1 AND ap.status = 'open'
          ORDER BY ap.created_at
          LIMIT 50`,
      )
      .bind(session.org.id)
      .all<ApprovalRow>(),
    db()
      .prepare(
        `SELECT e.id, e.type, e.subject_id, e.summary, e.ref_url, e.occurred_at, a.name AS automation_name
           FROM events e JOIN automations a ON a.id = e.automation_id
          WHERE e.org_id = ?1 AND e.occurred_at >= ?2
          ORDER BY e.occurred_at DESC
          LIMIT 2000`,
      )
      .bind(session.org.id, since)
      .all<EventRow>(),
  ]);

  const view = buildToday({
    now: new Date(),
    timezone: session.org.timezone,
    orgName: session.org.name,
    userName: session.user.name,
    approvals: approvals.results,
    events: events.results,
  });

  return (
    <>
      <AppHeader session={session} current="/" />
      <main className="page">
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}

        <div className="intro">
          <p className="eyebrow">{view.dateLine}</p>
          <h1 className="headline">{view.headline}</h1>
          <p className="subline">{view.subline}</p>
        </div>

        <section aria-label="Today in numbers" className="stats">
          {view.stats.map((s) => (
            <div key={s.key} className="stat">
              <span className="stat-label">
                <span className={`dot dot-${s.tone}`} aria-hidden="true" />
                {s.label}
              </span>
              <span className={s.value.length > 8 ? "stat-value stat-value-small" : "stat-value"}>{s.value}</span>
              {s.note && <span className="stat-note">{s.note}</span>}
            </div>
          ))}
        </section>

        <div className="columns">
          <section aria-labelledby="waiting-h" className="col-main">
            <h2 id="waiting-h" className="section-title">Waiting on you</h2>
            {view.waiting.length === 0 ? (
              <p className="empty">Nothing is waiting on you. New approvals will show here as soon as an automation asks.</p>
            ) : (
              <ol className="waiting">
                {view.waiting.map((w) => (
                  <li key={w.id} className="item">
                    <span className={`item-number tone-${w.tone}`}>{w.number}</span>
                    <div className="item-body">
                      <span className="item-title">{w.title}</span>
                      {w.detail && <span className="item-detail">{w.detail}</span>}
                      <span className="item-meta">
                        {w.automation_name} · since {w.since}
                      </span>
                    </div>
                    <div className="item-actions">
                      {mayDecide && (
                        <form action={`/api/approvals/${encodeURIComponent(w.id)}`} method="post" className="decide">
                          <button type="submit" name="decision" value="approve" className="button button-primary">
                            <Check size={16} aria-hidden="true" />
                            {decisionLabels(w.kind).approve}
                            <span className="visually-hidden">: {w.title}</span>
                          </button>
                          <button type="submit" name="decision" value="reject" className="button">
                            <X size={16} aria-hidden="true" />
                            {decisionLabels(w.kind).reject}
                            <span className="visually-hidden">: {w.title}</span>
                          </button>
                        </form>
                      )}
                      {w.ref_url && (
                        <a className="button button-quiet" href={w.ref_url} target="_blank" rel="noopener noreferrer">
                          Open
                          <ExternalLink size={14} aria-hidden="true" />
                          <span className="visually-hidden"> {w.title} (opens in a new tab)</span>
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <p className="phase-note">
              {mayDecide
                ? "Your decision goes straight back to the automation that asked. Open shows the item where it lives."
                : "Your access is view-only. The account owner approves and rejects."}
            </p>
          </section>

          <section aria-labelledby="ran-h" className="col-side">
            <h2 id="ran-h" className="section-title">What ran today</h2>
            {view.ran.length === 0 ? (
              <p className="empty">Nothing has run yet today.</p>
            ) : (
              <ol className="timeline">
                {view.ran.map((r) => (
                  <li key={r.id} className="tl">
                    <time className="tl-time">{r.time}</time>
                    <span className={`dot dot-${r.tone} tl-dot`} aria-hidden="true" />
                    {r.ref_url ? (
                      <a href={r.ref_url} target="_blank" rel="noopener noreferrer" className="tl-text">
                        {r.summary}
                      </a>
                    ) : (
                      <span className="tl-text">{r.summary}</span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        {(session.org.teamNote || session.org.nextCheckin) && (
          <section aria-labelledby="team-h" className="team-note">
            <h2 id="team-h" className="team-title">From your botLane team</h2>
            {session.org.teamNote && <p>{session.org.teamNote}</p>}
            {session.org.nextCheckin && (
              <p className="team-meta">
                Next check-in:{" "}
                {new Intl.DateTimeFormat("en-GB", {
                  timeZone: session.org.timezone,
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  hour: "2-digit",
                  minute: "2-digit",
                  hourCycle: "h23",
                }).format(new Date(session.org.nextCheckin))}
              </p>
            )}
          </section>
        )}
      </main>
    </>
  );
}

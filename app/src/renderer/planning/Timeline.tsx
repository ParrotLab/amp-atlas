import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { projectLink } from '../utils/links'
import { concern, daysBetween, longDate, projectStatus, today, type PlanGroup, type ProjectPlan } from './planItems'

const DAY = 86_400_000
const shift = (iso: string, days: number): string => new Date(Date.parse(`${iso}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10)

/** The days the timeline covers: every project's dates, but never more than about a year, and always some weeks around today. */
export function span(projects: ProjectPlan[], now = today()): { from: string; to: string } {
  const all = projects.flatMap(p => [p.started, p.ends]).flatMap(d => d ?? []).sort()
  const early = [shift(now, -14), all[0] ?? now].sort()[0]
  const late = [shift(now, 56), all.at(-1) ?? now].sort()[1]
  const from = [early, shift(now, -120)].sort()[1]
  return { from: `${from.slice(0, 8)}01`, to: [shift(late, 7), shift(now, 240)].sort()[0] }
}

/** The first day of each month in between. */
function months(from: string, to: string): string[] {
  const found: string[] = []
  for (let [y, m] = from.split('-').map(Number); ; m === 12 ? (y++, m = 1) : m++) {
    const at = `${y}-${String(m).padStart(2, '0')}-01`
    if (at > to) return found
    found.push(at)
  }
}

const says = (p: ProjectPlan): string =>
  p.started && p.ends ? `${longDate(p.started)} to ${longDate(p.ends)}` : p.ends ? `Ends ${longDate(p.ends)}, no start date` : p.started ? `Started ${longDate(p.started)}, no end date` : 'No dates'

/** Projects as bars over time. One without an end date fades out, and one without any dates says so. */
export default function Timeline({ groups, heading }: { groups: PlanGroup[]; heading: (group: PlanGroup) => ReactNode }) {
  const now = today()
  const { from, to } = span(groups.flatMap(g => g.projects), now)
  const days = daysBetween(from, to) || 1
  const at = (iso: string) => Math.min(100, Math.max(0, daysBetween(from, iso) / days * 100))
  return (
    <section className="card plan-timeline" aria-label="Timeline">
      <div className="plan-timeline-row plan-months" aria-hidden="true">
        <span />
        <span className="plan-track">
          {months(from, to).map(m => <small key={m} style={{ left: `${at(m)}%` }}>{new Date(`${m}T12:00:00`).toLocaleDateString('en-US', { month: 'short' })}</small>)}
          <b style={{ left: `${at(now)}%` }}>Today</b>
        </span>
      </div>
      {groups.map(g => (
        <section key={g.name} aria-label={g.name}>
          <h3>{heading(g)}</h3>
          <ul>
            {[...g.projects].sort((a, b) => (a.started ?? a.ends ?? '9').localeCompare(b.started ?? b.ends ?? '9')).map(p => {
              const start = p.started ?? (p.ends && shift(p.ends, -7))
              const end = p.ends ?? (p.started && [shift(p.started, 28), shift(now, 7)].sort()[1])
              const tone = concern(p)?.tone ?? projectStatus(p).tone
              return (
                <li key={p.key} className="plan-timeline-row">
                  <Link to={projectLink(p.system.id, p.path)}>{p.title}</Link>
                  <span className="plan-track">
                    <i className="plan-today" style={{ left: `${at(now)}%` }} />
                    {start && end
                      ? <span role="img" aria-label={says(p)} title={says(p)} className={`plan-span tone-${tone}${p.ends && p.started ? '' : ' open'}`} style={{ left: `${at(start)}%`, width: `${Math.max(1, at(end) - at(start))}%` }} />
                      : <small className="plan-none">No dates yet</small>}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </section>
  )
}

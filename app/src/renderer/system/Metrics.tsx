import type { MetricState, MetricSummary, SubSystemMetrics } from '../../shared/metrics'
import type { OpenSystem } from '../hooks/useEverySystem'
import { useMetrics } from '../hooks/useMetrics'
import Card from '../ui/Card'
import { HealthShape } from '../ui/Shapes'
import { amount, dates, goal } from '../utils/metrics'
import { when } from '../utils/when'
import './Metrics.css'

const STATE: Record<MetricState, string> = {
  'on-target': 'On target', near: 'Close to target', 'at-risk': 'At risk', off: 'Off target', old: 'Old number',
  'no-data': 'Waiting for the first number', 'no-target': 'No goal set',
}
/** How many finished weeks or months the bars go back. */
const SHOWN = 12
/** How many KPIs a sub-system shows on the map. */
export const ON_MAP = 3
const inWords = (m: MetricSummary): string | null => m.value === null ? null : `${m.name} ${amount(m.value, m.unit)}, ${STATE[m.state].toLowerCase()}`
/** A sub-system's main KPI in a few words, such as "Loaves sold 46, on target". */
export const headlineInWords = (metrics: SubSystemMetrics | null): string | null => metrics?.headline ? inWords(metrics.headline) : null
/** All of them, for someone who can't see the map. */
export const metricsInWords = (metrics: MetricSummary[]): string[] => metrics.flatMap(m => inWords(m) ?? [])

const State = ({ metric }: { metric: MetricSummary }) => (
  <span className="metric-state"><span aria-hidden="true"><HealthShape health={metric.health} size={14} /></span>{STATE[metric.state]}</span>
)

/** A few KPIs on one line each, for a card that's mostly about something else. */
export function MetricLines({ system, id }: { system: OpenSystem; id: string | null }) {
  const read = useMetrics([system]).read(system, id)
  if (!read) return null
  return (
    <ul className="metric-lines" aria-label="Metrics">
      {read.metrics.map(m => (
        <li key={m.metric}>
          <span className="row-text"><b>{m.name}</b><small>{[STATE[m.state], goal(m)].filter(Boolean).join(' · ')}</small></span>
          {m.value !== null && <strong>{amount(m.value, m.unit)}</strong>}
          <span aria-hidden="true"><HealthShape health={m.health} size={14} /></span>
        </li>
      ))}
    </ul>
  )
}

/** The same for a sub-system on the map, small enough to sit inside it. */
export function MapMetrics({ metrics }: { metrics: MetricSummary[] }) {
  return (
    <span className="map-metrics">
      {metrics.slice(0, ON_MAP).map(m => (
        <span key={m.metric}>
          <span><b>{m.name}</b><small>{goal(m) ?? STATE['no-target']}</small></span>
          <strong className={m.state === 'old' ? 'old' : ''}>{m.value === null ? '–' : amount(m.value, m.unit)}</strong>
          <span aria-hidden="true"><HealthShape health={m.health} size={12} /></span>
        </span>
      ))}
      {metrics.length > ON_MAP && <small>And {metrics.length - ON_MAP} more</small>}
    </span>
  )
}

/** The KPIs side by side, the main one first. With `sources`, each says where its number comes from. */
export function MetricCards({ metrics, sources }: { metrics: MetricSummary[]; sources?: boolean }) {
  return (
    <div className="metric-cards">
      {metrics.map(m => (
        <Card key={m.metric} title={m.name}>
          {m.value !== null && <p className={`metric-value${m.state === 'old' ? ' old' : ''}`}>{amount(m.value, m.unit)}</p>}
          <State metric={m} />
          <p className="metric-note">{[goal(m), m.window && dates(m.window)].filter(Boolean).join(' · ')}</p>
          {sources && m.source && <p className="metric-note">From {m.source}{m.measuredAt && `, measured ${when(m.measuredAt)}`}</p>}
          {sources && m.error && <p className="metric-problem">The last reading didn’t work: {m.error}</p>}
        </Card>
      ))}
    </div>
  )
}

/** Each finished week or month as a bar, with a line at the goal. */
function History({ metric }: { metric: MetricSummary }) {
  const bars = metric.history.slice(-SHOWN)
  if (bars.length < 2) return <p className="card-empty">The chart starts once there are two numbers to compare.</p>
  const top = Math.max(...bars.map(b => b.value), metric.target ?? 0) * 1.1 || 1
  const height = (value: number) => `${Math.max(0, value) / top * 100}%`
  return (
    <>
      <div className="metric-bars" aria-hidden="true">
        {metric.target !== null && <span className="metric-goal" style={{ bottom: height(metric.target) }}><small>Goal {amount(metric.target, metric.unit)}</small></span>}
        {bars.map((b, i) => (
          <span className="metric-bar" key={`${b.window.from} ${b.window.to}`}>
            <i style={{ height: height(b.value) }}>{i === bars.length - 1 && <b>{amount(b.value, metric.unit)}</b>}</i>
            <span className="metric-tip"><b>{amount(b.value, metric.unit)}</b>{dates(b.window)}</span>
          </span>
        ))}
      </div>
      <div className="metric-ends" aria-hidden="true"><small>{dates(bars[0].window)}</small><small>{dates(bars.at(-1)!.window)}</small></div>
      <details className="metric-table">
        <summary>See the numbers</summary>
        <table>
          <thead><tr><th scope="col">Dates</th><th scope="col">{metric.name}</th></tr></thead>
          <tbody>{[...bars].reverse().map(b => <tr key={`${b.window.from} ${b.window.to}`}><td>{dates(b.window)}</td><td>{amount(b.value, metric.unit)}</td></tr>)}</tbody>
        </table>
      </details>
    </>
  )
}

/** Every KPI in full: the number, its goal, how it has moved, and where it came from. */
export function MetricsTab({ metrics, problem }: { metrics: MetricSummary[]; problem: string | null }) {
  if (!metrics.length) return <p className="card-empty">No metrics are set for this sub-system yet.</p>
  return (
    <div className="page-column">
      {problem && <p className="metric-problem" role="status">Atlas couldn’t get the newest numbers: {problem}</p>}
      {metrics.map(m => (
        <Card key={m.metric} title={m.name} action={<State metric={m} />}>
          <div className="metric-full">
            <div>
              {m.value !== null && <p className={`metric-value${m.state === 'old' ? ' old' : ''}`}>{amount(m.value, m.unit)}</p>}
              <p className="metric-note">{goal(m)}</p>
              {m.window && <p className="metric-note">{dates(m.window)}</p>}
              {m.measuredAt && <p className="metric-note">Measured {when(m.measuredAt)}</p>}
              {m.source && <p className="metric-note">From {m.source}</p>}
              {m.error && <p className="metric-problem">The last reading didn’t work: {m.error}</p>}
            </div>
            {m.value !== null && <div><History metric={m} /></div>}
          </div>
        </Card>
      ))}
    </div>
  )
}

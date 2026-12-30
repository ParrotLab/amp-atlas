import type { Scorecard, ScorecardMetric } from '../../shared/api/types'
import { judge } from '../../shared/metrics'
import { HealthShape, type Health } from '../ui/Shapes'
import { amount, dates, day } from '../utils/metrics'
import '../system/Metrics.css'
import './Scorecard.css'

type Judged = ReturnType<typeof judge>
const STATES: Record<Judged | 'none', { health: Health; says: string }> = {
  'on-target': { health: 'on-track', says: 'On target' },
  near: { health: 'watch', says: 'Close to target' },
  'at-risk': { health: 'at-risk', says: 'At risk' },
  off: { health: 'off-track', says: 'Off target' },
  none: { health: 'none', says: 'No goal set' },
}

/** How a metric is doing: its newest week against its weekly goal, or its total against where that should be by now. */
export function stateOf({ weeklyGoal, values, total, pace, better }: ScorecardMetric, card: Pick<Scorecard, 'finishedWeeks'>): Judged | null {
  const [value, wanted] = weeklyGoal != null ? [values[newest(card)] ?? null, weeklyGoal] : [total, pace]
  return value === null || wanted === null ? null : judge(value, wanted, better)
}

export const State = ({ metric, card }: { metric: ScorecardMetric; card: Pick<Scorecard, 'finishedWeeks'> }) => {
  const state = stateOf(metric, card)
  const { health, says } = STATES[state ?? 'none']
  // A goal without any numbers yet isn't the same as having no goal.
  return <span className="metric-state"><span aria-hidden="true"><HealthShape health={health} size={14} /></span>{state === null && (metric.goal ?? metric.weeklyGoal) != null ? 'No numbers yet' : says}</span>
}

/** An unknown number is a dash, never 0. */
export const shown = (value: number | null | undefined, { unit }: Pick<ScorecardMetric, 'unit'>): string => value === null || value === undefined ? '–' : amount(value, unit)

/** The newest finished week. */
export const newest = ({ finishedWeeks }: Pick<Scorecard, 'finishedWeeks'>): number => finishedWeeks - 1

/** How many finished weeks reached the weekly goal. */
export const reached = ({ values, weeklyGoal, better }: ScorecardMetric, { finishedWeeks }: Scorecard): string =>
  `${values.filter(v => v !== null && weeklyGoal != null && (better === 'higher' ? v >= weeklyGoal : v <= weeklyGoal)).length} of ${finishedWeeks} weeks reached the goal`

/** How much of the goal is done: the newest week's, or the quarter's with a line where it should be by now. */
export function Progress({ metric, card }: { metric: ScorecardMetric; card: Scorecard }) {
  const { pace } = metric
  const [goal, total] = metric.weeklyGoal != null ? [metric.weeklyGoal, metric.values[newest(card)]] : [metric.goal, metric.total]
  if (goal === null || total === null) return null
  const part = (value: number) => `${Math.min(100, Math.max(0, value / goal * 100))}%`
  return (
    <span className="score-progress" role="img" aria-label={`${Math.round(total / goal * 100)}% of the goal`}>
      <span style={{ width: part(total) }} />
      {pace !== null && <i style={{ left: part(pace) }} />}
    </span>
  )
}

const short = (value: number, metric: ScorecardMetric): string =>
  metric.unit === 'dollars' && value >= 1000 ? `$${(value / 1000).toFixed(1)}k` : amount(value, metric.unit)

/** Every week of the quarter as a bar, with a line at the weekly goal, or a week's share of the quarter's. The table has the same numbers. */
export function WeekBars({ metric, card, height }: { metric: ScorecardMetric; card: Scorecard; height: number }) {
  const goal = metric.weeklyGoal ?? (metric.goal === null ? null : metric.goal / card.weeks.length)
  const top = Math.max(goal ?? 0, ...metric.values.map(v => v ?? 0)) * 1.15 || 1
  const size = (value: number) => `${Math.max(0, value) / top * 100}%`
  return (
    <div className="score-chart" aria-hidden="true">
      {goal !== null && <small className="score-goal-key">Goal: {amount(goal, metric.unit)} a week</small>}
      <div className="score-bars" style={{ height }}>
        {card.weeks.map((week, i) => {
          const value = metric.values[i]
          return (
            <span key={week.from} className={i === newest(card) ? 'now' : ''} title={value === null ? undefined : `${dates(week)}: ${amount(value, metric.unit)}`}>
              {value !== null && <><small>{short(value, metric)}</small><i style={{ height: size(value) }} /></>}
            </span>
          )
        })}
        {goal !== null && <span className="score-goal" style={{ bottom: size(goal) }} />}
      </div>
      <div className="score-days">{card.weeks.map(week => <small key={week.from}>{day(week.from)}</small>)}</div>
    </div>
  )
}

/** The finished weeks in one small shape, for a row. */
export function Spark({ metric, card }: { metric: ScorecardMetric; card: Scorecard }) {
  const values = metric.values.slice(0, card.finishedWeeks)
  const top = Math.max(...values.map(v => v ?? 0)) || 1
  return <span className="score-spark" aria-hidden="true">{values.map((v, i) => <i key={card.weeks[i].from} style={{ height: `${Math.max(0, v ?? 0) / top * 100}%` }} />)}</span>
}

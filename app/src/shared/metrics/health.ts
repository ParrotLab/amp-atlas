import type { SystemConfig } from '../company/schema'
import type { MetricValue, Unit } from './format'

type Kpi = SystemConfig['kpis'][number]

export type MetricState = 'on-target' | 'near' | 'at-risk' | 'off' | 'old' | 'no-data' | 'no-target'
/** The words the shapes use. Old, missing and target-less numbers are all grey, never green. */
export type MetricHealth = 'on-track' | 'watch' | 'at-risk' | 'off-track' | 'none'

const HEALTH: Record<MetricState, MetricHealth> = {
  'on-target': 'on-track', near: 'watch', 'at-risk': 'at-risk', off: 'off-track', old: 'none', 'no-data': 'none', 'no-target': 'none',
}

/** Missing a target by up to a quarter of it is close, and by up to half is at risk. Any more is off target. */
const NEAR = 0.25
const AT_RISK = 0.5
export const OLD_AFTER_HOURS = 48

const HOUR = 3_600_000
const DAY = 24 * HOUR

export interface MetricSummary {
  metric: string
  name: string
  subSystem: string | null
  unit: Unit
  target: number | null
  better: Kpi['better']
  /** The newest finished number, even when it's old. */
  value: number | null
  window: MetricValue['window'] | null
  measuredAt: string | null
  source: string | null
  /** Why the newest reading failed, when it did. */
  error: string | null
  state: MetricState
  health: MetricHealth
  /** How far along the target is, from 0 to 1. */
  progress: number
  /** Finished windows, oldest first. */
  history: { window: MetricValue['window']; value: number }[]
}

export interface SubSystemMetrics {
  /** The first KPI the settings list. Its health and progress are the ring's. */
  headline: MetricSummary | null
  progress: number
  health: MetricHealth
  metrics: MetricSummary[]
}

export interface MetricOptions {
  now: Date
  timeZone: string
  oldAfterHours?: number
}

const start = (day: string): number => Date.parse(`${day}T00:00:00Z`)
const dayIn = (time: number, timeZone: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(time)

export function progressTo(value: number, target: number, better: Kpi['better']): number {
  const [part, whole] = better === 'higher' ? [value, target] : [target, value]
  if (whole <= 0) return part >= whole ? 1 : 0
  return Math.min(1, Math.max(0, part / whole))
}

export function judge(value: number, target: number, better: Kpi['better']): 'on-target' | 'near' | 'at-risk' | 'off' {
  const short = better === 'higher' ? target - value : value - target
  if (short <= 0) return 'on-target'
  // The tiny extra keeps exactly 25% from missing by a rounding error.
  const within = (part: number) => short <= Math.abs(target) * part + 1e-9
  return within(NEAR) ? 'near' : within(AT_RISK) ? 'at-risk' : 'off'
}

/** Compare one KPI with its target, using only finished windows: half a week always looks bad. */
export function summarize(kpi: Kpi, values: MetricValue[], { now, timeZone, oldAfterHours = OLD_AFTER_HOURS }: MetricOptions): MetricSummary {
  const readings = values
    .filter((v) => v.metric === kpi.metric)
    .filter((v) => !v.window.from || v.window.to < dayIn(Date.parse(v.measuredAt), timeZone))
    .sort((a, b) => a.window.to.localeCompare(b.window.to) || Date.parse(a.measuredAt) - Date.parse(b.measuredAt))

  // The newest good reading of each window, oldest window first.
  const good = [...new Map(readings.filter((v) => !v.error).map((v) => [`${v.window.from ?? ''}/${v.window.to}`, v])).values()]
  const latest = good.at(-1) ?? null
  const newest = readings.at(-1) ?? null

  const wrongUnit = latest && latest.unit !== kpi.unit
    ? `The settings say ${kpi.unit}, but this number is in ${latest.unit}.` : null
  const value = wrongUnit ? null : latest?.value ?? null

  let state: MetricState = 'no-data'
  if (latest && value !== null) {
    const { from, to } = latest.window
    // A source that keeps sending last month's number is as stopped as one that sends nothing.
    // The gap between readings says when the next is due: a 4-week number can still come weekly.
    const before = good.at(-2)?.window.to
    const step = from ? Math.min(start(to) - start(from) + DAY, before && before < to ? start(to) - start(before) : Infinity) : Infinity
    const nextDue = start(to) + step + DAY
    const age = Math.max(now.getTime() - Date.parse(latest.measuredAt), now.getTime() - nextDue)
    if (age > oldAfterHours * HOUR) state = 'old'
    else state = kpi.target === undefined ? 'no-target' : judge(value, kpi.target, kpi.better)
  }

  return {
    metric: kpi.metric,
    name: kpi.name,
    subSystem: kpi.subSystem ?? null,
    unit: kpi.unit,
    target: kpi.target ?? null,
    better: kpi.better,
    value,
    window: latest?.window ?? null,
    measuredAt: latest?.measuredAt ?? null,
    source: latest?.source ?? newest?.source ?? null,
    error: wrongUnit ?? newest?.error ?? null,
    state,
    health: HEALTH[state],
    progress: value !== null && kpi.target !== undefined ? progressTo(value, kpi.target, kpi.better) : 0,
    history: wrongUnit ? [] : good.flatMap((v) => (v.value === null ? [] : [{ window: v.window, value: v.value }])),
  }
}

/** Everything a ring, card or Metrics tab needs. Without a sub-system, it covers the whole system. */
export function subSystemMetrics(
  system: Pick<SystemConfig, 'kpis'>, subSystem: string | null, values: MetricValue[], options: MetricOptions,
): SubSystemMetrics {
  const metrics = system.kpis
    .filter((kpi) => subSystem === null || kpi.subSystem === subSystem)
    .map((kpi) => summarize(kpi, values, options))
  const headline = metrics[0] ?? null
  return { headline, progress: headline?.progress ?? 0, health: headline?.health ?? 'none', metrics }
}

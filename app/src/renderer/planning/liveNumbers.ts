import type { OpenSystem } from '../hooks/useEverySystem'
import type { MetricsNow } from '../hooks/useMetrics'
import { amount } from '../utils/metrics'
import type { BreakthroughPlan } from './planItems'

const idOf = (system: OpenSystem): string => system.companyId ?? system.id

/** Every metric a breakthrough can be about: the KPIs each system already measures. */
export const metricChoices = (systems: OpenSystem[]): { id: string; name: string }[] =>
  systems.flatMap(s => s.metrics?.kpis.map(k => ({ id: `${idOf(s)}/${k.metric}`, name: `${k.name} (${s.name})` })) ?? [])

/**
 * A breakthrough with the newest number its metric has, instead of the one somebody typed. What's typed stays when
 * the metric can't be read, or has no numbers yet.
 */
export function withLiveNumber(b: BreakthroughPlan, systems: OpenSystem[], metrics: MetricsNow): BreakthroughPlan {
  if (!b.metric) return b
  const [where, ...rest] = b.metric.split('/')
  const system = systems.find(s => idOf(s).toLowerCase() === where.trim().toLowerCase())
  const summary = system && metrics.read(system, null)?.metrics.find(m => m.metric === rest.join('/').trim())
  if (!system || !summary) return { ...b, live: null }
  return {
    ...b,
    live: { summary, system },
    now: summary.value === null ? b.now : amount(summary.value, summary.unit),
    target: b.target ?? (summary.target === null ? null : amount(summary.target, summary.unit)),
    measure: b.measure ?? summary.name,
  }
}

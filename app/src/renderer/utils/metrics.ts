import type { MetricSummary, MetricValue, Unit } from '../../shared/metrics'

/** A number the way people write it: 46%, $1,200, 3.5 hours. */
export function amount(value: number, unit: Unit): string {
  const digits = Math.abs(value) < 10 && unit !== 'percent' ? 1 : 0
  if (unit === 'dollars') return value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
  const number = value.toLocaleString('en-US', { maximumFractionDigits: digits })
  return unit === 'percent' ? `${number}%` : unit === 'hours' ? `${number} ${number === '1' ? 'hour' : 'hours'}` : number
}

export const goal = ({ target, unit, better }: Pick<MetricSummary, 'target' | 'unit' | 'better'>): string | null =>
  target === null ? null : `Goal ${amount(target, unit)} or ${better === 'higher' ? 'more' : 'less'}`

/** Days have no time zone, so they're read and written as UTC. */
export const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

export const dates = ({ from, to }: MetricValue['window']): string => from && from !== to ? `${day(from)} to ${day(to)}` : day(to)

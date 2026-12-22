import { findPerson, systemsFor } from '../company/readCompany'
import type { Company, SystemConfig } from '../company/schema'
import type { MetricValue } from './format'
import { subSystemMetrics, type SubSystemMetrics } from './health'

/** What the pages need to show one system's KPIs. */
export interface SystemMetrics {
  /** In the order the settings list them, so the first one in a sub-system is its main one. */
  kpis: SystemConfig['kpis']
  values: MetricValue[]
  timeZone: string
  oldAfterHours?: number
}

/** A system's KPIs, for its managers and admins. Null for everyone else, and for a system without any. */
export function metricsFor(company: Company, systemId: string, login: string, values: MetricValue[]): SystemMetrics | null {
  const reader = findPerson(company.people, login)
  if (!reader || reader.role === 'user') return null
  const system = systemsFor(company, reader).find((s) => s.id === systemId)
  if (!system?.kpis.length) return null
  return { kpis: system.kpis, values, timeZone: company.timeZone, oldAfterHours: system.results?.oldAfterHours }
}

/** One sub-system's KPIs judged against their targets, or the whole system's. Null when it has none. */
export function metricsIn(metrics: SystemMetrics | null, subSystem: string | null, now = new Date()): SubSystemMetrics | null {
  if (!metrics) return null
  const { values, timeZone, oldAfterHours } = metrics
  const read = subSystemMetrics(metrics, subSystem, values, { now, timeZone, oldAfterHours })
  return read.headline && read
}

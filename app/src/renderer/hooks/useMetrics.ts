import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { metricsIn, type MetricValue, type SubSystemMetrics } from '../../shared/metrics'
import type { OpenSystem } from './useEverySystem'
import { AUTH_CHANGED_EVENT } from './useAuth'

type Measured = Pick<OpenSystem, 'companyId' | 'metrics'>
interface Readings { values: MetricValue[]; problem: string | null; askedAt: number }

const ASK_EVERY = 10 * 60_000
const TRY_AGAIN_AFTER = 60_000
/** Enough for a year of history, however far apart the numbers are. */
const DAYS_BACK = 365
const NONE: Readings = { values: [], problem: null, askedAt: 0 }

// One copy for the whole app: every ring on a page needs the same numbers, and they should ask once.
const kept = new Map<string, Readings>()
const watching = new Set<() => void>()
/** Goes up each time the numbers change, so everything showing them draws again. */
let changes = 0
/** Goes up when someone signs in or out, so an answer meant for the last person is dropped. */
let person = 0

const tell = (): void => { changes++; watching.forEach(w => w()) }
export const forgetMetrics = (): void => { person++; kept.clear(); tell() }
window.addEventListener(AUTH_CHANGED_EVENT, forgetMetrics)

async function ask(id: string): Promise<void> {
  const before = kept.get(id) ?? NONE
  if (Date.now() - before.askedAt < ASK_EVERY) return
  kept.set(id, { ...before, askedAt: Date.now() })
  const asker = person
  const since = new Date(Date.now() - DAYS_BACK * 86_400_000).toISOString().slice(0, 10)
  const answer = await window.api.server.ask('metrics', id, { since }).catch(() => null)
  if (asker !== person) return
  const askedAt = Date.now()
  if (answer?.ok) kept.set(id, { values: answer.value.values, problem: answer.value.lastRead?.error ?? null, askedAt })
  else if (answer?.reason === 'not_connected') kept.set(id, { ...NONE, askedAt })
  // The last numbers stay when the server can't be reached. Anything else means they're not this person's to see.
  else kept.set(id, { values: !answer || answer.reason === 'offline' || answer.reason === 'server_error' ? before.values : [], problem: answer?.error ?? null, askedAt: askedAt - ASK_EVERY + TRY_AGAIN_AFTER })
  tell()
}

const watch = (redraw: () => void) => { watching.add(redraw); return () => { watching.delete(redraw) } }

export interface MetricsNow {
  /** One sub-system's KPIs, or the whole system's for null. Null when there are none to show. */
  read: (system: Measured, subSystem: string | null) => SubSystemMetrics | null
  /** Why a system's numbers couldn't be read the last time, if they couldn't. */
  problem: (system: Measured) => string | null
}

/** The newest numbers for these systems' KPIs, from the company's server. */
export function useMetrics(systems: Measured[]): MetricsNow {
  const now = useSyncExternalStore(watch, () => changes)
  const ids = systems.flatMap(s => s.metrics && s.companyId ? [s.companyId] : []).join(' ')

  useEffect(() => {
    if (!ids) return
    const again = () => { if (!document.hidden) ids.split(' ').forEach(id => void ask(id)) }
    again()
    const timer = setInterval(again, TRY_AGAIN_AFTER)
    return () => clearInterval(timer)
  }, [ids, now])

  const read = useCallback<MetricsNow['read']>((system, subSystem) => metricsIn(
    system.metrics, kept.get(system.companyId ?? '')?.values ?? [], subSystem,
  ), [now]) // eslint-disable-line react-hooks/exhaustive-deps
  const problem = useCallback<MetricsNow['problem']>(system => kept.get(system.companyId ?? '')?.problem ?? null, [now]) // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => ({ read, problem }), [read, problem])
}

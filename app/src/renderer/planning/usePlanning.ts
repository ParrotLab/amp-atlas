import { useCallback, useEffect, useMemo, useState } from 'react'
import type { SystemPlanning } from '../../shared/planning/planning'
import { useEverySystem, type OpenSystem, type WholeCompany } from '../hooks/useEverySystem'
import { onWorkChanged, useWork } from '../hooks/useWork'
import type { AllWork } from '../utils/workItems'
import { useMetrics } from '../hooks/useMetrics'
import { withLiveNumber } from './liveNumbers'
import { findBriefs, placesOf, type AllPlans, type Brief, type BreakthroughPlan } from './planItems'

// Kept between pages, like the rest of what's read from the systems.
const latest = new Map<string, SystemPlanning>()
/** Counts reads of each system, so a slow one never replaces a newer one. */
const turns = new Map<string, number>()
export const forgetPlanning = (): void => { latest.clear() }

async function readPlanning(system: OpenSystem): Promise<void> {
  const mine = (turns.get(system.id) ?? 0) + 1
  turns.set(system.id, mine)
  const r = await window.api.system.planning(system.folder).catch(() => null)
  if (turns.get(system.id) !== mine) return
  // What it saw last is better than nothing when a system can't be read for a moment.
  latest.set(system.id, r?.planning ?? latest.get(system.id) ?? { projects: [], breakthroughs: [], mine: { projects: [], breakthroughs: [] } })
}

export interface Planning {
  whole: WholeCompany | null
  work: AllWork | null
  plans: AllPlans | null
  /** Read one system's plans again now, after writing something in it. */
  reload: (system: OpenSystem) => Promise<void>
}

/** Every breakthrough and project in the systems a person can see. */
export function usePlanning(): Planning {
  const whole = useEverySystem()
  const work = useWork(whole)
  const [read, setRead] = useState(() => new Map(latest))

  const reload = useCallback(async (system: OpenSystem) => { await readPlanning(system); setRead(new Map(latest)) }, [])
  useEffect(() => {
    if (!whole) return
    let gone = false
    const readAll = () => void Promise.all(whole.systems.map(readPlanning)).then(() => { if (!gone) setRead(new Map(latest)) })
    readAll()
    const stop = onWorkChanged(readAll)
    return () => { gone = true; stop() }
  }, [whole])

  const metrics = useMetrics(whole?.systems ?? [])
  const plans = useMemo((): AllPlans | null => {
    if (!whole || !whole.systems.every(s => read.has(s.id))) return null
    const gather = <P extends { path: string; systems: string[] | null }>(of: (p: SystemPlanning) => P[]) =>
      whole.systems.flatMap(system => of(read.get(system.id)!).map(p => ({ ...p, key: `${system.id} ${p.path}`, system, places: placesOf(whole, { ...p, system }) })))
    const live = (b: BreakthroughPlan) => withLiveNumber(b, whole.systems, metrics)
    return {
      projects: gather(p => p.projects).sort((a, b) => a.title.localeCompare(b.title)),
      // The order is theirs to choose. Ones that don't say where they go come after, the ones in progress first.
      breakthroughs: gather(p => p.breakthroughs).map(live).sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || ORDER[a.phase] - ORDER[b.phase] || a.title.localeCompare(b.title)),
      mine: { projects: gather(p => p.mine.projects), breakthroughs: gather(p => p.mine.breakthroughs).map(live) },
    }
  }, [whole, read, metrics])
  return { whole, work, plans, reload }
}
const ORDER = { progress: 0, planned: 1, completed: 2 }

/** The leadership meeting's briefs, newest first. With `about`, only the ones that mention it. Empty for anyone who isn't an admin. */
export function useBriefs(whole: WholeCompany | null, work: AllWork | null, about?: string): Brief[] {
  const [files, setFiles] = useState<string[]>([])
  const where = whole?.planning?.briefs
  const system = where && whole.systems.find(s => s.companyId === where.system)
  const folder = where?.folder ?? ''
  useEffect(() => {
    if (!system) return
    let gone = false
    const read = about === undefined
      ? window.api.fs.listFiles(system.folder).then(r => r.files ?? [])
      : window.api.system.search(system.folder, about).then(r => (r.hits ?? []).map(h => h.path))
    void read.then(found => { if (!gone) setFiles(found) }, () => {})
    return () => { gone = true }
  }, [system, about])
  return useMemo(() => system ? findBriefs(system, folder, files, about === undefined ? work?.items ?? [] : []) : [], [system, folder, files, about, work])
}

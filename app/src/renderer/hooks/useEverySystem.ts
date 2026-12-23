import { useEffect, useState } from 'react'
import type { CompanyPerson, CompanyTeam, SystemAbout } from '../../shared/company/about'
import type { SystemMetrics } from '../../shared/metrics'
import type { System } from '../../shared/system/readSystem'
import { primaryColor } from '../utils/appearance'
import type { SystemConfig } from '../utils/systemStore'
import { useCompanyNow } from './useCompany'
import { useSystems } from './useNavigationData'

/** One system a person can open, with what's inside its published version. */
export interface OpenSystem {
  /** Its id in the sidebar and in links. */
  id: string
  /** Its id in the company's settings. */
  companyId: string | null
  name: string
  color: string
  icon: string
  folder: string
  about: SystemAbout | null
  /** Its KPIs. Null for people who don't see them, and for a system without any. */
  metrics: SystemMetrics | null
  contents: System
}

export interface WholeCompany extends CompanyTeam {
  systems: OpenSystem[]
}

// Kept between pages, so going back to one shows what was there and then updates it.
let last: WholeCompany | null = null
export const forgetEverySystem = (): void => { last = null }

async function readAll(systems: SystemConfig[]): Promise<WholeCompany> {
  const [team, read] = await Promise.all([
    window.api.company.team().catch(() => null),
    Promise.all(systems.filter(s => s.folderPath).map(async (s): Promise<OpenSystem | null> => {
      const r = await window.api.system.read(s.folderPath).catch(() => null)
      if (!r?.ok || !r.system) return null
      return {
        id: s.id, companyId: r.id ?? null, name: s.name, color: r.about?.color ?? primaryColor(s.gradient), icon: r.about?.icon ?? s.icon,
        folder: s.folderPath, about: r.about ?? null, metrics: r.metrics ?? null, contents: r.system,
      }
    })),
  ])
  return { ...(team ?? { people: [], gates: [], stalledAfterDays: 7, jobsNeedProject: false }), systems: read.flatMap(s => s ?? []) }
}

/** What's in every system this person can see. Null until the first read. */
export function useEverySystem(on = true): WholeCompany | null {
  const systems = useSystems()
  const updatedAt = useCompanyNow()?.updatedAt
  const [whole, setWhole] = useState(last)

  useEffect(() => {
    if (!on) return
    let cancelled = false
    void readAll(systems).then(now => {
      last = now
      if (!cancelled) setWhole(now)
    })
    return () => { cancelled = true }
  }, [on, systems, updatedAt])

  return whole
}

/** A person's name. Settings use GitHub usernames, and older readmes just have a name. */
export function nameOf(people: CompanyPerson[], who: string): string {
  return people.find(p => p.login.toLowerCase() === who.toLowerCase())?.name ?? who
}

/** The GitHub username or name of whoever runs a sub-system, or the whole system when none is given. */
export function managerOf(system: OpenSystem, subSystemId?: string | null): string | null {
  const own = system.about?.subSystems.find(s => s.id === subSystemId)?.manager
  return own ?? system.contents.subSystems.find(s => s.id === subSystemId)?.manager ?? system.about?.manager ?? null
}

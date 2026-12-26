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
export const forgetEverySystem = (): void => { last = null; lookedAt.clear() }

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

const REFRESHED = 'amp:systems-refreshed'
const AGAIN_AFTER = 60_000
const LOOK_EVERY = 5 * 60_000
const lookedAt = new Map<string, number>()

/** Get what others published in every system, not only the one that's open. Many parts of the app ask, so each system waits a minute. */
async function refreshAll(systems: SystemConfig[]): Promise<void> {
  const now = Date.now()
  const old = systems.filter(s => s.folderPath && now - (lookedAt.get(s.folderPath) ?? 0) >= AGAIN_AFTER)
  for (const s of old) lookedAt.set(s.folderPath, now)
  const found = await Promise.all(old.map(s => window.api.git.refreshMain(s.folderPath).catch(() => null)))
  if (found.some(r => r?.updated)) window.dispatchEvent(new Event(REFRESHED))
}

/** What's in every system this person can see. Null until the first read. */
export function useEverySystem(on = true): WholeCompany | null {
  const systems = useSystems()
  const updatedAt = useCompanyNow()?.updatedAt
  const [whole, setWhole] = useState(last)

  useEffect(() => {
    if (!on) return
    let turn = 0
    let gone = false
    const read = () => {
      const mine = ++turn
      void readAll(systems).then(now => {
        if (mine !== turn) return
        last = now
        if (!gone) setWhole(now)
      })
    }
    // What's on this computer shows at once, and what others published follows.
    const refresh = () => void refreshAll(systems)
    read()
    refresh()
    window.addEventListener(REFRESHED, read)
    window.addEventListener('focus', refresh)
    const timer = setInterval(refresh, LOOK_EVERY)
    return () => {
      gone = true
      window.removeEventListener(REFRESHED, read)
      window.removeEventListener('focus', refresh)
      clearInterval(timer)
    }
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

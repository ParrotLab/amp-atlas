import type { Job } from '../../shared/api/types'
import type { Places } from '../hooks/usePlaces'
import { subSystemLink } from '../utils/links'
import { asDay, daysAgo } from '../utils/clock'

export type GroupBy = 'system' | 'next' | 'agent'

export interface JobGroup {
  key: string
  name: string
  link: string | null
  jobs: Job[]
}
/** The groups under one heading. Only “System” has headings above its groups. */
export interface JobSection { system: string | null; groups: JobGroup[] }

const byNext = (a: Job, b: Job): number => (a.nextAt ?? '~').localeCompare(b.nextAt ?? '~') || a.name.localeCompare(b.name)

function groupsOf(jobs: Job[], groupOf: (job: Job) => Omit<JobGroup, 'jobs'>): JobGroup[] {
  const groups = new Map<string, JobGroup>()
  for (const job of [...jobs].sort(byNext)) {
    const group = groupOf(job)
    if (!groups.has(group.key)) groups.set(group.key, { ...group, jobs: [] })
    groups.get(group.key)!.jobs.push(job)
  }
  return [...groups.values()]
}

/** In the order of a list, with everything that isn't in it last. */
const inOrder = (order: string[]) => (a: { key: string }, b: { key: string }): number => {
  const at = (key: string) => order.includes(key) ? order.indexOf(key) : order.length
  return at(a.key) - at(b.key)
}

function bySubSystem(system: string, jobs: Job[], places: Places): JobGroup[] {
  const at = places.open(system)
  const subSystems = at?.contents.subSystems ?? []
  return groupsOf(jobs, job => {
    const sub = subSystems.find(s => s.id === places.subSystemOf(system, job.playbooks))
    return sub ? { key: sub.id, name: sub.name, link: subSystemLink(at!.id, sub.id) } : { key: '', name: at ? 'Not in one sub-system' : 'All jobs', link: null }
  }).sort(inOrder(subSystems.map(s => s.id)))
}

const DAYS = { today: 'Today', tomorrow: 'Tomorrow', later: 'Later', none: 'No planned time' }

/** Jobs in groups, each with the one that runs next at the top. */
export function groupJobs(jobs: Job[], by: GroupBy, places: Places, now = new Date()): JobSection[] {
  if (by === 'agent') {
    return [{
      system: null,
      groups: groupsOf(jobs, job => ({ key: `${job.system} ${job.agent}`, ...places.agent(job.system, job.agent) })).sort((a, b) => a.name.localeCompare(b.name)),
    }]
  }
  if (by === 'next') {
    const today = asDay(now)
    const tomorrow = asDay(daysAgo(-1, now))
    return [{
      system: null,
      groups: groupsOf(jobs, job => {
        const day = job.nextAt && asDay(new Date(job.nextAt))
        const key = !day ? 'none' : day <= today ? 'today' : day === tomorrow ? 'tomorrow' : 'later'
        return { key, name: DAYS[key], link: null }
      }).sort(inOrder(Object.keys(DAYS))),
    }]
  }
  const systems = [...new Set(jobs.map(j => j.system))].map(key => ({ key })).sort(inOrder(places.systems.map(s => s.id)))
  return systems.map(({ key }) => ({ system: key, groups: bySubSystem(key, jobs.filter(j => j.system === key), places) }))
}

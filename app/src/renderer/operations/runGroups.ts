import type { RunSummary } from '../../shared/api/types'
import type { Places } from '../hooks/usePlaces'
import { dayName } from '../utils/clock'
import { jobLink } from '../utils/links'

export type RunsBy = 'day' | 'system' | 'job'

export interface RunGroup {
  key: string
  /** Each part of the heading, with its page. */
  title: { name: string; link: string | null }[]
  runs: RunSummary[]
}

const plain = (name: string) => [{ name, link: null }]

/** Runs in groups, newest first in each. The group with the newest run comes first. */
export function groupRuns(runs: RunSummary[], by: RunsBy, places: Places, jobName: (system: string, id: string) => string): RunGroup[] {
  const groupOf = (r: RunSummary): Omit<RunGroup, 'runs'> => {
    if (by === 'day') {
      const at = new Date(r.startedAt ?? r.createdAt)
      return { key: at.toDateString(), title: plain(dayName(at)) }
    }
    if (by === 'system') return { key: `${r.system} ${r.subSystem}`, title: places.parts(r.system, r.subSystem) }
    if (!r.job || !r.system) return { key: '', title: plain('Not part of a job') }
    return { key: `${r.system} ${r.job}`, title: [{ name: jobName(r.system, r.job), link: jobLink(r.system, r.job) }] }
  }
  const groups = new Map<string, RunGroup>()
  for (const run of runs) {
    const group = groupOf(run)
    if (!groups.has(group.key)) groups.set(group.key, { ...group, runs: [] })
    groups.get(group.key)!.runs.push(run)
  }
  return [...groups.values()]
}

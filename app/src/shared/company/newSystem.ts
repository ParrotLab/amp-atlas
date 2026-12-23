import { stringify } from 'yaml'
import type { HealthCheck } from '../system/checkSystem'
import { FORMAT_VERSION } from './schema'

/** A repo an admin could add to Atlas as a system. */
export interface RepoChoice { repo: string; private: boolean; updatedAt: string | null }

/** What Atlas saw in a repo, and what it needs to ask before adding it. */
export interface RepoLook {
  repo: string
  subSystems: { id: string; name: string }[]
  playbooks: number
  sops: number
  agents: string[]
  checks: HealthCheck[]
  /** Everyone who can be its manager. `sees` is false when their own settings leave this system out. */
  managers: { login: string; name: string; sees: boolean }[]
  /** Names of the people who will have it straight away. */
  seenBy: string[]
  /** The colors other systems use. */
  taken: string[]
}

export interface NewSystem { repo: string; name: string; summary: string; color: string; manager: string }

const words = (repo: string): string[] => (repo.split('/').pop() ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)

/** “bakery/orders_system” is called “Orders System”. */
export const nameForRepo = (repo: string): string => words(repo).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')

/** The system's short id, which is also its settings file's name. */
export function idForRepo(repo: string, taken: string[]): string {
  const all = words(repo)
  const short = all.length > 1 && all.at(-1) === 'system' ? all.slice(0, -1) : all
  const id = short.join('-') || 'system'
  let free = id
  for (let n = 2; taken.includes(free); n++) free = `${id}-${n}`
  return free
}

/** The new system's settings file. */
export const systemFile = ({ repo, name, summary, color, manager }: NewSystem, subSystems: RepoLook['subSystems']): string => stringify({
  version: FORMAT_VERSION,
  name: name.trim(),
  repo,
  color,
  ...summary.trim() && { summary: summary.trim() },
  manager,
  ...subSystems.length && { 'sub-systems': subSystems.map(({ id, name }) => ({ id, name })) },
}, { lineWidth: 0 })

import type { System } from '../system/readSystem'
import { findPerson } from './readCompany'
import type { Company, Person, SystemConfig } from './schema'

export interface Reviewer { login: string; name: string }

/** One approval a draft needs. */
export interface Approval {
  /** What it's for: a gate's name, or the part of the company the files belong to. */
  about: string
  /** Why the gate is there. Only gates have one. */
  why?: string
  gate: boolean
  /** Who to ask. Null when the author may approve this themselves. */
  ask: Reviewer | null
  /** Others who could approve it instead. */
  orElse: Reviewer[]
}

export interface ReviewPlan {
  approvals: Approval[]
  /** Everyone else who can open the system, for a second opinion. */
  others: Reviewer[]
  /** Admins may publish without waiting. */
  canSkip: boolean
}

/**
 * Files that make things happen by themselves on everyone's computer or on GitHub, so an admin
 * looks at them in every company, whatever its own gates say.
 */
export const RUNS_BY_ITSELF: Company['approvals']['gates'][number] = {
  name: 'Automatic actions',
  why: 'These files can run things on everyone’s computer.',
  systems: 'all',
  files: ['**/.claude/settings*.json', '**/.claude/hooks/**', '**/.mcp.json', '.github/workflows/**'],
  approvers: 'admin',
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** `*` matches any part of a name, and `**` also matches folders. */
export function matches(pattern: string, path: string): boolean {
  const parts = pattern.split(/(\*\*\/|\*\*|\*)/).map((part) =>
    part === '**/' ? '(?:.*/)?' : part === '**' ? '.*' : part === '*' ? '[^/]*' : part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
  return new RegExp(`^${parts.join('')}$`, 'i').test(path)
}

/** The sub-system a file belongs to, going by where it is. Null for files the whole system shares. */
export function subSystemOf(path: string, contents: System, config: { subSystems: Pick<SystemConfig['subSystems'][number], 'id' | 'name' | 'alsoCalled'>[] }): string | null {
  const ids = config.subSystems.map((s) => s.id)
  const [top, second = '', third = ''] = path.split('/')
  const known = (name: string): string | null => {
    const wanted = name.replace(/\.md$/i, '')
    return config.subSystems.find((s) => [s.id, s.name, ...s.alsoCalled].some((n) => same(n, wanted)))?.id ?? null
  }
  if (top === '.claude' && second === 'skills') {
    const listed = contents.playbooks.find((p) => p.id === third)?.subSystem
    // A playbook that was removed can only be placed by its name.
    return listed && ids.includes(listed) ? listed : known(/^(.+?)__/.exec(third)?.[1] ?? '')
  }
  if (top === '.claude' && second === 'agents') {
    const named = known(third.replace(/(-agent)?\.md$/i, ''))
    if (named) return named
    const runs = contents.agents.find((a) => a.path === path)?.playbooks ?? []
    const worksFor = new Set(contents.playbooks.filter((p) => runs.includes(p.id)).map((p) => p.subSystem))
    const [only] = worksFor
    return worksFor.size === 1 && only && ids.includes(only) ? only : null
  }
  return ['readmes', 'reference', 'work', 'tools'].includes(top) ? known(second) : null
}

/**
 * Who has to approve a draft: whoever runs each part it changes, and whoever each gate names.
 * The author is never asked to approve their own work. When they run that part, the next person up
 * is asked, and an admin may approve it themselves.
 */
export function planReview(company: Company, system: SystemConfig, contents: System, login: string, files: string[]): ReviewPlan {
  const author = findPerson(company.people, login)
  const isAdmin = author?.role === 'admin'
  const asReviewer = (p: Person): Reviewer => ({ login: p.github, name: p.name })
  const canOpen = (p: Person): boolean => p.systems === 'all' || p.systems.includes(system.id)
  const team = company.people.filter((p) => !same(p.github, login))
  const admins = team.filter((p) => p.role === 'admin')
  const people = (logins: (string | undefined)[]): Person[] => {
    const found = logins.flatMap((l) => (l && findPerson(company.people, l)) || [])
    return found.filter((p, i) => found.indexOf(p) === i)
  }
  /**
   * Ask the first who isn't the author. `may` is everyone allowed to approve, in order, and `runs`
   * is who it belongs to. An admin only approves their own work when it's theirs to approve.
   */
  const approval = (about: string, may: Person[], runs: Person[] = may, gate = false, why?: string): Approval => {
    const own = isAdmin && runs.some((p) => same(p.github, login))
    const others = may.filter((p) => !same(p.github, login))
    const rest = (others.length ? others : admins).map(asReviewer)
    return { about, why, gate, ask: own ? null : rest[0] ?? null, orElse: own ? rest : rest.slice(1) }
  }
  /** Whoever runs a part of the system, then whoever runs all of it, then the admins. */
  const managersOf = (id: string | null): Person[] =>
    people([system.subSystems.find((s) => s.id === id)?.manager, system.manager, ...admins.map((p) => p.github)])
  const adminsHere = people([findPerson(company.people, system.manager)?.role === 'admin' ? system.manager : undefined, ...company.people.filter((p) => p.role === 'admin').map((p) => p.github)])

  const approvals: Approval[] = []
  const gated = new Set<string>()
  for (const gate of [RUNS_BY_ITSELF, ...company.approvals.gates]) {
    if (gate.systems !== 'all' && !gate.systems.includes(system.id)) continue
    const covered = files.filter((file) => gate.files.some((pattern) => matches(pattern, file)))
    if (!covered.length) continue
    if (gate.approvers === 'manager') {
      for (const id of new Set(covered.map((file) => subSystemOf(file, contents, system)))) approvals.push(approval(gate.name, managersOf(id), managersOf(id).slice(0, 1), true, gate.why))
    } else approvals.push(approval(gate.name, gate.approvers === 'admin' ? adminsHere : people(gate.approvers), undefined, true, gate.why))
    covered.forEach((file) => gated.add(file))
  }

  const parts = new Set(files.filter((file) => !gated.has(file)).map((file) => subSystemOf(file, contents, system)))
  if (company.approvals.default === 'admin') { if (parts.size) approvals.push(approval(system.name, adminsHere)) }
  else for (const id of parts) approvals.push(approval(system.subSystems.find((s) => s.id === id)?.name ?? system.name, managersOf(id), managersOf(id).slice(0, 1)))

  return { approvals, others: team.filter(canOpen).map(asReviewer), canSkip: isAdmin }
}

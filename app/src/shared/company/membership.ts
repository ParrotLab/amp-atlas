import { findPerson, systemsFor } from './readCompany'
import { iconsOf } from './about'
import type { Company, Role, SystemIcon } from './schema'

/** What Atlas tells a person about their company once it has found them in its people list. */
export interface Membership {
  /** The company's settings repo, as owner/name. */
  repo: string
  company: string
  person: { login: string; name: string; role: Role }
  systems: MemberSystem[]
  /** The company's other systems. They have names, so Atlas can say who to ask, but nothing else about them. */
  closed: ClosedSystem[]
}

export interface ClosedSystem { id: string; name: string; manager: string }

export interface MemberSystem {
  id: string
  name: string
  repo: string
  color: string
  icon: SystemIcon
  subSystems: number
  /** Who approves drafts there. */
  manager: string
}

/** Null when the person isn't in the company's people list. */
export function membershipOf(company: Company, repo: string, login: string): Membership | null {
  const person = findPerson(company.people, login)
  if (!person) return null
  const nameOf = (login: string): string => findPerson(company.people, login)?.name ?? login
  const open = systemsFor(company, person)
  const icons = iconsOf(company.systems)
  return {
    repo,
    company: company.name,
    person: { login: person.github, name: person.name, role: person.role },
    systems: open.map((s) => ({
      id: s.id,
      name: s.name,
      repo: s.repo,
      color: s.color,
      icon: icons.get(s.id)!,
      subSystems: s.subSystems.length,
      manager: nameOf(s.manager),
    })),
    closed: company.systems.filter((s) => !open.includes(s)).map((s) => ({ id: s.id, name: s.name, manager: nameOf(s.manager) })),
  }
}

/** Where a signed-in person stands with their company. */
export type CompanyStatus =
  | { state: 'joined'; membership: Membership }
  | { state: 'found'; memberships: Membership[] }
  /** Signed in, but in nobody's people list yet. */
  | { state: 'none'; login: string }
  /** They have a company, but its settings have a mistake and there are no earlier ones to use. */
  | { state: 'broken'; repo: string; problems: string[] }
  | { state: 'offline' }

export interface CopyProgress {
  state: 'waiting' | 'downloading' | 'ready' | 'failed'
  /** 0 to 100 while downloading. */
  percent: number
  /** What went wrong, in words the person can act on. */
  message?: string
}

export interface SystemCopy extends MemberSystem, CopyProgress {
  /** Set once the system can be opened. */
  folder?: string
}

export interface SyncProgress {
  settings: CopyProgress
  systems: SystemCopy[]
}

import { findPerson, systemsFor } from './readCompany'
import type { Company, Role, SystemConfig } from './schema'

export interface CompanyPerson {
  login: string
  name: string
  role: Role
  /** The systems they work in, out of the ones the reader can see. */
  systems: string[]
}

/** What the company's settings add to a system's own files. */
export interface SystemAbout {
  summary: string | null
  color: string
  /** GitHub usernames, matched to names with the people list. */
  manager: string
  subSystems: { id: string; name: string; manager: string; alsoCalled: string[] }[]
}

export const aboutSystem = (system: SystemConfig): SystemAbout => ({
  summary: system.summary ?? null,
  color: system.color,
  manager: system.manager,
  subSystems: system.subSystems.map((s) => ({ id: s.id, name: s.name, alsoCalled: s.alsoCalled, manager: s.manager ?? system.manager })),
})

/** One thing that always needs a certain person's approval. */
export interface CompanyGate {
  name: string
  why: string | null
  systems: string[]
  /** GitHub usernames of everyone who can approve it. */
  approvers: string[]
}

/** What the pages show about the company besides its systems. */
export interface CompanyTeam {
  people: CompanyPerson[]
  gates: CompanyGate[]
  /** Work with no change for this many days counts as stalled. */
  stalledAfterDays: number
  /** Whether a new agent or job has to name an approved project. */
  jobsNeedProject: boolean
}

/** Everyone who shares a system with this person. Only an admin sees people they share nothing with. */
export function peopleFor(company: Company, login: string): CompanyPerson[] {
  const reader = findPerson(company.people, login)
  if (!reader) return []
  const mine = systemsFor(company, reader).map((s) => s.id)
  return company.people.map((p) => ({
    login: p.github,
    name: p.name,
    role: p.role,
    systems: systemsFor(company, p).map((s) => s.id).filter((id) => mine.includes(id)),
  })).filter((p) => p.systems.length > 0 || p.login === reader.github || reader.role === 'admin')
}

export function teamFor(company: Company, login: string): CompanyTeam {
  const people = peopleFor(company, login)
  const reader = findPerson(company.people, login)
  const mine = reader ? systemsFor(company, reader) : []
  const gates = company.approvals.gates.flatMap((g): CompanyGate[] => {
    const systems = mine.filter((s) => g.systems === 'all' || g.systems.includes(s.id))
    if (!systems.length) return []
    const approvers = Array.isArray(g.approvers) ? g.approvers
      : g.approvers === 'admin' ? company.people.filter((p) => p.role === 'admin').map((p) => p.github)
      : [...new Set(systems.flatMap((s) => [s.manager, ...s.subSystems.flatMap((sub) => sub.manager ?? [])]))]
    return [{ name: g.name, why: g.why ?? null, systems: systems.map((s) => s.id), approvers }]
  })
  return { people, gates, stalledAfterDays: company.stalledAfterDays, jobsNeedProject: !!company.guardrails?.agents.jobsNeedApprovedProject }
}

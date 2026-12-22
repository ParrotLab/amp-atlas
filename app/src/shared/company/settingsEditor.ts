import { isMap, isSeq, parseDocument, type YAMLMap } from 'yaml'
import type { Company, Person } from './schema'

/** What every person and agent gets, and the file each one is in. */
export const COMPANY_FILES = [
  { path: 'company/mission.md', name: 'Mission and values', about: 'Why the company exists and how it works', missing: 'Not written yet' },
  { path: 'company/instructions.md', name: 'Shared Claude instructions', about: 'Loaded in every system', missing: 'Not written yet' },
  { path: 'company/brand.md', name: 'Brand voice', about: 'How the company sounds', missing: 'Not written yet' },
  { path: 'config/standards/playbook.md', name: 'Playbook properties', about: 'The fields a new playbook starts with', missing: 'Atlas’s own' },
] as const

/** The company's settings as they are on GitHub now, for the admins who change them. */
export interface CompanySettings {
  repo: string
  server: string | null
  people: Person[]
  systems: { id: string; name: string }[]
  /** Which of the shared files have been written. */
  written: string[]
  lastChange: { what: string; who: string; when: string } | null
}

export const PEOPLE_FILE = 'config/people.yaml'

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** What this person runs, by name. Someone else has to run it before they can leave or become a user. */
export function runsNow(company: Company, login: string): string[] {
  return company.systems.flatMap((system) => [
    ...same(system.manager, login) ? [system.name] : [],
    ...system.subSystems.filter((sub) => sub.manager && same(sub.manager, login)).map((sub) => `${sub.name} in ${system.name}`),
  ])
}

/** Change, add or (with null) take out one person. The rest of the file stays as people wrote it, notes included. */
export function editPeople(source: string, login: string, person: Person | null): string {
  const doc = parseDocument(source)
  const list = doc.get('people')
  if (!isSeq(list)) throw new Error('people.yaml has no list of people')
  const at = list.items.findIndex((item) => isMap(item) && same(String(item.get('github')), login))
  if (!person) {
    if (at >= 0) list.items.splice(at, 1)
  } else {
    const systems = person.systems === 'all' ? 'all' : doc.createNode(person.systems, { flow: true })
    if (at >= 0) {
      const old = list.items[at] as YAMLMap
      const now = old.toJSON() as Partial<Person>
      if (now.name !== person.name) old.set('name', person.name)
      if (now.role !== person.role) old.set('role', person.role)
      if (JSON.stringify(now.systems) !== JSON.stringify(person.systems)) old.set('systems', systems)
    } else {
      const added = doc.createNode({ github: person.github, name: person.name, role: person.role }) as YAMLMap
      added.set('systems', systems)
      added.spaceBefore = true
      list.add(added)
    }
  }
  return doc.toString({ lineWidth: 0, flowCollectionPadding: false })
}

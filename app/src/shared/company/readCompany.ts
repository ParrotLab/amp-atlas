import type { z } from 'zod'
import { closest, readFile, type FileResult, type Problem } from './readFile'
import { SCHEMAS, type Camel, type Company, type Person, type SystemConfig } from './schema'

/** Settings files by their path in the repo, such as `config/people.yaml`. */
export type Files = Record<string, string>

export interface CompanyResult {
  /** Null when anything is wrong, because half of a company's settings is worse than the last good ones. */
  company: Company | null
  problems: Problem[]
}

const SYSTEM_FILE = /^config\/systems\/([^/]+)\.ya?ml$/

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** GitHub usernames ignore capital letters, so this does too. */
export const findPerson = (people: Person[], login: string): Person | undefined =>
  people.find((p) => same(p.github, login))

export const systemsFor = (company: Company, person: Person): SystemConfig[] =>
  person.systems === 'all' ? company.systems : company.systems.filter((s) => person.systems.includes(s.id))

/** Turn the files in a company's repo into its settings, checking each file and then how they fit together. */
export function readCompany(files: Files): CompanyResult {
  const problems: Problem[] = []
  const error = (file: string, line: number | null, message: string): void => {
    problems.push({ file, line, message, level: 'error' })
  }

  const read = <S extends z.ZodType>(file: string, schema: S): FileResult<Camel<z.output<S>>> => {
    const result = readFile(file, files[file] ?? '', schema)
    problems.push(...result.problems)
    return result
  }
  const has = (file: string): boolean => files[file] !== undefined
  const required = (file: string): void => {
    if (!has(file)) error(file, null, 'This file is missing. Atlas can’t open the company without it.')
  }

  required('config/company.yaml')
  required('config/people.yaml')
  const company = has('config/company.yaml') ? read('config/company.yaml', SCHEMAS.company) : null
  const people = has('config/people.yaml') ? read('config/people.yaml', SCHEMAS.people) : null
  const gates = has('config/gates.yaml') ? read('config/gates.yaml', SCHEMAS.gates) : null
  const inbox = has('config/inbox.yaml') ? read('config/inbox.yaml', SCHEMAS.inbox) : null
  const guardrails = has('config/guardrails.yaml') ? read('config/guardrails.yaml', SCHEMAS.guardrails) : null
  const planning = has('config/planning.yaml') ? read('config/planning.yaml', SCHEMAS.planning) : null

  const systems = Object.keys(files).sort().flatMap((file) => {
    const name = SYSTEM_FILE.exec(file)?.[1]
    if (!name) return []
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
      error(file, null, 'The file’s name should be lowercase words joined with dashes, like “orders.yaml”.')
      return []
    }
    return [{ id: name, file, ...read(file, SCHEMAS.system) }]
  })
  if (!systems.length) error('config/systems/', null, 'There are no systems yet. Add one file for each system.')

  // Everything below compares files, so it waits until each file makes sense by itself.
  if (problems.some((p) => p.level === 'error')) return { company: null, problems }

  const team = people!.value!.people
  const systemIds = systems.map((s) => s.id)
  const guess = (word: string, options: string[]): string => {
    const near = closest(word, options)
    return near ? ` Did you mean “${near}”?` : ''
  }
  const needPerson = (login: string, file: string, line: number | null): void => {
    if (!findPerson(team, login)) error(file, line, `“${login}” isn’t in people.yaml.${guess(login, team.map((p) => p.github))}`)
  }
  const needManager = (login: string, file: string, line: number | null): void => {
    needPerson(login, file, line)
    const person = findPerson(team, login)
    if (person?.role === 'user') error(file, line, `${person.name} can’t be a manager here because their role is “user”.`)
  }
  const needSystems = (ids: 'all' | string[], file: string, line: (i: number) => number | null): void => {
    if (ids !== 'all') ids.forEach((id, i) => {
      if (!systemIds.includes(id)) error(file, line(i), `There’s no system called “${id}”.${guess(id, systemIds)}`)
    })
  }

  const peopleFile = 'config/people.yaml'
  team.forEach((person, i) => {
    const line = (...path: PropertyKey[]): number | null => people!.locate(['people', i, ...path])
    if (team.findIndex((p) => same(p.github, person.github)) < i) error(peopleFile, line('github'), `“${person.github}” is here twice. Keep one.`)
    needSystems(person.systems, peopleFile, (n) => line('systems', n))
  })
  if (!team.some((p) => p.role === 'admin')) error(peopleFile, people!.locate(['people']), 'At least one person needs the role “admin”.')

  systems.forEach(({ file, value, locate }, i) => {
    const system = value!
    const twin = systems.slice(0, i).find((s) => same(s.value!.repo, system.repo))
    if (twin) error(file, locate(['repo']), `“${system.repo}” is already used by ${twin.value!.name}.`)
    needManager(system.manager, file, locate(['manager']))
    const names = new Set<string>()
    system.subSystems.forEach((sub, n) => {
      if (sub.manager) needManager(sub.manager, file, locate(['sub-systems', n, 'manager']))
      for (const name of [sub.id, ...sub.alsoCalled]) {
        if (names.has(name.toLowerCase())) error(file, locate(['sub-systems', n]), `“${name}” is used by two sub-systems.`)
        names.add(name.toLowerCase())
      }
    })
    const subs = system.subSystems.map((s) => s.id)
    const metrics = new Set<string>()
    system.kpis.forEach((kpi, n) => {
      if (kpi.subSystem && !subs.includes(kpi.subSystem)) {
        error(file, locate(['kpis', n, 'sub-system']), `${system.name} has no sub-system called “${kpi.subSystem}”.${guess(kpi.subSystem, subs)}`)
      }
      if (kpi.owner) needPerson(kpi.owner, file, locate(['kpis', n, 'owner']))
      if (metrics.has(kpi.metric)) error(file, locate(['kpis', n, 'metric']), `“${kpi.metric}” is here twice. Keep one.`)
      metrics.add(kpi.metric)
    })
  })

  gates?.value?.gates.forEach((gate, i) => {
    const file = 'config/gates.yaml'
    needSystems(gate.systems, file, (n) => gates.locate(['gates', i, 'systems', n]))
    if (typeof gate.approvers !== 'string') {
      gate.approvers.forEach((login, n) => needPerson(login, file, gates.locate(['gates', i, 'approvers', n])))
    }
  })

  if (planning?.value) {
    const file = 'config/planning.yaml'
    if (planning.value.briefs) needSystems([planning.value.briefs.system], file, () => planning.locate(['briefs', 'system']))
    planning.value.assistant?.people.forEach((login, n) => needPerson(login, file, planning.locate(['assistant', 'people', n])))
  }

  if (problems.some((p) => p.level === 'error')) return { company: null, problems }

  const { name, timeZone, logo, server, stalledAfterDays } = company!.value!
  return {
    problems,
    company: {
      name, timeZone, logo, server, stalledAfterDays,
      people: team,
      systems: systems.map(({ id, value }) => {
        const { version: _version, ...system } = value!
        return { id, ...system }
      }),
      approvals: { default: gates?.value?.default ?? 'manager', gates: gates?.value?.gates ?? [] },
      inbox: inbox?.value?.types ?? null,
      guardrails: guardrails?.value ? { spending: guardrails.value.spending, sending: guardrails.value.sending, agents: guardrails.value.agents } : null,
      ...(planning?.value && { planning: { mostActiveProjects: planning.value.mostActiveProjects, briefs: planning.value.briefs, assistant: planning.value.assistant } }),
    },
  }
}

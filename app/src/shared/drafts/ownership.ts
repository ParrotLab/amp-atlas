import { parse } from 'yaml'
import { findPerson } from '../company/readCompany'
import type { Person } from '../company/schema'
import { readProperties } from '../system/readSystem'
import { projectOf, type Project } from '../work/work'
import type { ChangedFile, Check } from './submitCheck'

/** New files that have to say who answers for them, and which approved project they're for. */
const AGENT = /^\.claude\/agents\/[^/]+\.md$/
const JOB = /^jobs\/[^/]+\.ya?ml$/

/** The one person this names: a GitHub username, a full name, or a first name nobody else has. */
export function findOwner(people: Person[], who: string): Person | undefined {
  const wanted = who.trim().replace(/^@/, '').toLowerCase()
  if (!wanted) return undefined
  const byName = people.filter((p) => p.name.toLowerCase() === wanted)
  const byFirst = people.filter((p) => p.name.toLowerCase().split(/\s+/)[0] === wanted)
  return findPerson(people, wanted) ?? (byName.length === 1 ? byName[0] : byFirst.length === 1 ? byFirst[0] : undefined)
}

export interface Rules {
  people: Person[]
  /** The projects in the Live Version. Getting there means someone approved them. */
  projects: Pick<Project, 'path' | 'name' | 'state' | 'approved'>[]
}

const text = (value: unknown): string => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''

function readFields(path: string, source: string): Record<string, unknown> {
  if (AGENT.test(path)) return readProperties(source).properties
  try {
    const data: unknown = parse(source, { prettyErrors: false, logLevel: 'error' })
    return data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : {}
  } catch { return {} }
}

/** What's wrong with the project a file names, or null when it's approved and still going. */
function projectProblem(named: string, projects: Rules['projects']): string | null {
  if (!named) return 'It needs an approved project.'
  const path = projectOf(named.replace(/\/+$/, '')) ?? named
  const project = projects.find((p) => p.path === path)
  if (!project) return `Its project, “${named}”, isn’t in the Live Version yet. Publish the project first.`
  if (project.state === 'done') return `Its project, “${project.name}”, is finished.`
  if (project.state === 'paused') return `Its project, “${project.name}”, is paused.`
  if (project.state === 'planned' || !project.approved) return `Its project, “${project.name}”, isn’t approved yet.`
  return null
}

/** Every new agent and job needs an owner and an approved project. Without them it can't be sent or published. */
export function checkOwners(files: ChangedFile[], read: (path: string) => string | null, { people, projects }: Rules): Check {
  const check: Check = { about: 'New agents and jobs have an owner and an approved project', problems: [], blocks: true }
  for (const { path, change } of files) {
    if (change !== 'added' || !(AGENT.test(path) || JOB.test(path))) continue
    const fields = readFields(path, read(path) ?? '')
    const owner = text(fields.owner)
    const problems = [
      !owner ? 'It needs an owner.' : findOwner(people, owner) ? null : `Its owner, “${owner}”, isn’t in the company’s list of people.`,
      projectProblem(text(fields.project), projects),
    ].filter((p) => p !== null)
    if (problems.length) check.problems.push({ file: path, message: problems.join(' ') })
  }
  return check
}

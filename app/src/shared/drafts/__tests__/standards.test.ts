import { describe, expect, it } from 'vitest'
import type { Person } from '../../company/schema'
import { checkOwners, findOwner, type Rules } from '../ownership'
import { checkProperties } from '../propertyRules'

const person = (github: string, name: string): Person => ({ github, name, role: 'manager', systems: 'all' })
const people = [person('larkspur-morgan', 'Morgan Vale'), person('larkspur-sam', 'Sam Oak'), person('sam-too', 'Sam Birch')]
const at = (id: string) => `work/baking/projects/${id}`
const projects: Rules['projects'] = [
  { path: at('ovens'), name: 'Ovens', state: null, approved: true }, { path: at('idea'), name: 'Idea', state: null, approved: false },
  { path: at('old'), name: 'Old', state: 'done', approved: true }, { path: at('later'), name: 'Later', state: 'paused', approved: true },
]
const JOB = 'jobs/count.yaml', AGENT = '.claude/agents/desk-agent.md'
const problem = (path: string, text: string, change: 'added' | 'changed' = 'added') => checkOwners([{ path, change }], () => text, { people, projects }).problems[0]?.message ?? null

describe('new agents and jobs', () => {
  it('finds a person by username, name, or a first name only they have', () => {
    expect(['@Larkspur-Morgan', 'morgan vale', 'Morgan', 'Sam', 'Jo', ''].map((who) => findOwner(people, who)?.name)).toEqual(['Morgan Vale', 'Morgan Vale', 'Morgan Vale', undefined, undefined, undefined])
  })
  it('need an owner and an approved project', () => {
    expect(problem(JOB, 'name: Count\n')).toBe('It needs an owner. It needs an approved project.')
    expect(problem(AGENT, '# No properties')).toBe('It needs an owner. It needs an approved project.')
    expect(problem(JOB, `owner: Jo\nproject: ${at('ovens')}/\n`)).toBe('Its owner, “Jo”, isn’t in the company’s list of people.')
    expect(problem(JOB, `owner: morgan\nproject: ${at('ovens')}/README.md\n`)).toBeNull()
    expect(problem(AGENT, `---\nowner: larkspur-morgan\nproject: ${at('ovens')}\n---\n`)).toBeNull()
  })
  it.each([['idea', 'isn’t approved yet'], ['old', 'is finished'], ['later', 'is paused'], ['new', 'isn’t in the Live Version yet']])('can’t use the project “%s”', (id, why) => {
    expect(problem(JOB, `owner: morgan\nproject: ${at(id)}\n`)).toContain(why)
  })
  it('leaves files that were already there alone', () => expect(problem(JOB, 'name: Count\n', 'changed')).toBeNull())
})

describe('the company’s standard for properties', () => {
  const subSystems = [{ id: 'baking', name: 'Baking', alsoCalled: ['Ovens'] }]
  const check = (path: string, properties: string, standards = {}) =>
    checkProperties([{ path, change: 'changed' }], () => `---\n${properties}\n---\n`, { subSystems, standards }).problems[0]?.message ?? null
  const FILE = '.claude/skills/baking__proof-playbook/SKILL.md'
  const good = 'name: baking__proof-playbook\ndescription: Proofs\nsystem: bakery\nsub-pillar: Ovens\nrun-mode: autonomous (daily)\nstatus: A\nlast-updated: 2026-01-31'
  it('is happy with a complete file, older names included', () => expect(check(FILE, good)).toBeNull())
  it('says what’s missing or wrong', () => {
    expect(check(FILE, 'name: proof\nrun-mode: sometimes\nsub-system: garden\nlast-updated: soon')).toBe(
      'Still needs description, system, status. Its name should be “baking__proof-playbook”, the same as its folder. Its run mode should be interactive or autonomous. There’s no sub-system called “garden”. Its last-updated date should look like 2026-01-31.')
    expect(check(AGENT, 'name: desk-agent')).toBe('Still needs description, run-mode.')
  })
  it('follows the company’s own list when it has one', () => {
    expect(check(FILE, good, { playbook: '---\nname: {{id}}\naudience: {{audience}}\n---\n' })).toBe('Still needs audience.')
  })
})

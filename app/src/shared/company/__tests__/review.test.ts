import { describe, expect, it } from 'vitest'
import { readSystem } from '../../system/readSystem'
import { matches, planReview, subSystemOf } from '../review'
import type { Company, Person } from '../schema'

const person = (github: string, role: Person['role'], systems: Person['systems'] = 'all'): Person => ({ github, name: github.toUpperCase(), role, systems })
const kitchen: Company['systems'][number] = {
  id: 'kitchen', name: 'Kitchen', repo: 'larkspur-bakery/kitchen_system', color: '#E2572B', manager: 'riley', kpis: [],
  subSystems: [
    { id: 'baking', name: 'Baking', manager: 'morgan', alsoCalled: ['ovens'] },
    { id: 'stock', name: 'Stock', alsoCalled: [] },
  ],
}
const company = (gates: Company['approvals']['gates'] = [], byDefault: 'manager' | 'admin' = 'manager'): Company => ({
  name: 'Larkspur Bakery', timeZone: 'America/Chicago', stalledAfterDays: 7, systems: [kitchen], inbox: null, guardrails: null,
  people: [person('sam', 'admin'), person('riley', 'admin'), person('morgan', 'manager', ['kitchen']), person('casey', 'user', ['kitchen']), person('lee', 'user', ['orders'])],
  approvals: { default: byDefault, gates },
})
const contents = readSystem({
  '.claude/skills/count-loaves/SKILL.md': '---\nsub-system: ovens\n---\n',
  '.claude/agents/helper.md': '---\nskills: count-loaves\n---\n',
}, kitchen)
const plan = (login: string, files: string[], of = company()) => planReview(of, kitchen, contents, login, files)
const asks = (...args: Parameters<typeof plan>) => plan(...args).approvals.map((a) => [a.about, a.ask?.login ?? null])

describe('which files a gate covers', () => {
  it.each([
    ['**/*refund*', 'a/b/refund-policy.md', true], ['**/*refund*', 'Refunds.md', true], ['**/*refund*', 'refunds/how.md', false],
    ['**/*refund*/**', 'work/refunds/a/b.md', true], ['reference/prices/**', 'reference/prices/x/y.md', true],
    ['reference/*.md', 'reference/a/b.md', false], ['a+b.md', 'aab.md', false],
  ])('%s and %s: %s', (pattern, path, covered) => expect(matches(pattern, path)).toBe(covered))
})

describe('which sub-system a file belongs to', () => {
  it.each([
    ['.claude/skills/count-loaves/SKILL.md', 'baking'], ['.claude/skills/count-loaves/notes/a.md', 'baking'],
    ['.claude/skills/stock__removed-playbook/SKILL.md', 'stock'], ['.claude/agents/stock-agent.md', 'stock'],
    ['.claude/agents/helper.md', 'baking'], ['readmes/ovens.md', 'baking'], ['work/stock/a.md', 'stock'],
    ['reference/shared/tone.md', null], ['README.md', null], ['.claude/settings.json', null],
  ])('%s: %s', (path, id) => expect(subSystemOf(path, contents, kitchen)).toBe(id))
})

describe('who approves a draft', () => {
  it('asks whoever runs each part it changes', () => {
    expect(asks('casey', ['readmes/baking.md'])).toEqual([['Baking', 'morgan']])
    expect(asks('casey', ['readmes/baking.md', 'readmes/stock.md', 'README.md'])).toEqual([['Baking', 'morgan'], ['Stock', 'riley'], ['Kitchen', 'riley']])
  })
  it('asks the next person up when a manager changes their own part', () => {
    expect(asks('morgan', ['readmes/baking.md'])).toEqual([['Baking', 'riley']])
  })
  it('lets an admin approve their own part, and still asks for the rest', () => {
    const mine = plan('riley', ['README.md', 'readmes/baking.md'])
    expect(mine.approvals.map((a) => a.ask?.login ?? null)).toEqual([null, 'morgan'])
    expect(mine.canSkip).toBe(true)
    expect(plan('casey', ['README.md']).canSkip).toBe(false)
  })
  it('asks who the gate names, and only them, for the files it covers', () => {
    const gates = [{ name: 'Money', why: 'Prices matter.', systems: 'all' as const, files: ['reference/prices/**'], approvers: 'admin' as const }]
    expect(plan('casey', ['reference/prices/a.md'], company(gates)).approvals).toEqual([
      { about: 'Money', why: 'Prices matter.', gate: true, ask: { login: 'riley', name: 'RILEY' }, orElse: [{ login: 'sam', name: 'SAM' }] },
    ])
    expect(asks('casey', ['reference/prices/a.md', 'readmes/baking.md'], company(gates))).toEqual([['Money', 'riley'], ['Baking', 'morgan']])
    expect(asks('casey', ['reference/prices/a.md'], company([{ ...gates[0], systems: ['orders'] }]))).toEqual([['Kitchen', 'riley']])
    expect(asks('casey', ['reference/prices/a.md'], company([{ ...gates[0], approvers: ['morgan'] }]))).toEqual([['Money', 'morgan']])
  })
  it('never lets someone who isn’t an admin approve their own work, even when a gate only names them', () => {
    const gates = [{ name: 'Recipes', systems: 'all' as const, files: ['**'], approvers: ['morgan'] }]
    expect(asks('morgan', ['README.md'], company(gates))).toEqual([['Recipes', 'sam']])
  })
  it('always has an admin look at files that run things by themselves', () => {
    const files = ['.claude/settings.json', '.claude/hooks/a.sh', 'work/baking/.mcp.json', '.github/workflows/check.yml']
    for (const file of files) expect(asks('morgan', [file])).toEqual([['Automatic actions', 'riley']])
    expect(asks('casey', ['.claude/skills/count-loaves/settings.json'])).toEqual([['Baking', 'morgan']])
  })
  it('asks an admin for everything when the company says so', () => {
    expect(asks('casey', ['readmes/baking.md'], company([], 'admin'))).toEqual([['Kitchen', 'riley']])
  })
  it('offers everyone else who can open the system', () => {
    expect(plan('casey', []).others.map((p) => p.login)).toEqual(['sam', 'riley', 'morgan'])
  })
})

import { describe, expect, it } from 'vitest'
import { iconsOf, teamFor } from '../about'
import type { Company, Person } from '../schema'

const person = (github: string, role: Person['role'], systems: Person['systems']): Person => ({ github, name: github.toUpperCase(), role, systems })
const system = (id: string, manager: string): Company['systems'][number] => ({
  id, name: id, repo: `larkspur-bakery/${id}`, color: '#E2572B', manager, kpis: [], subSystems: [{ id: 'one', name: 'One', manager: 'morgan', alsoCalled: [] }],
})
const company: Company = {
  name: 'Larkspur Bakery', timeZone: 'America/Chicago', stalledAfterDays: 5, inbox: null, guardrails: null,
  systems: [system('kitchen', 'riley'), system('orders', 'sam')],
  people: [person('sam', 'admin', 'all'), person('riley', 'manager', ['kitchen']), person('casey', 'user', ['kitchen']), person('lee', 'user', ['orders'])],
  approvals: { default: 'manager', gates: [
    { name: 'Prices', systems: 'all', files: ['a'], approvers: 'admin' }, { name: 'Refunds', systems: ['orders'], files: ['a'], approvers: ['lee'] },
    { name: 'Recipes', systems: 'all', files: ['a'], approvers: 'manager' },
  ] },
}

describe('who a person works with', () => {
  it('leaves out people and gates in systems they can’t open', () => {
    const team = teamFor(company, 'Casey')
    expect(team.people.map((p) => [p.login, p.systems])).toEqual([['sam', ['kitchen']], ['riley', ['kitchen']], ['casey', ['kitchen']]])
    expect(team.gates.map((g) => [g.name, g.systems, g.approvers])).toEqual([['Prices', ['kitchen'], ['sam']], ['Recipes', ['kitchen'], ['riley', 'morgan']]])
    expect(team.stalledAfterDays).toBe(5)
  })
  it('shows an admin everyone, and a stranger no one', () => {
    expect(teamFor(company, 'sam').people).toHaveLength(4)
    expect(teamFor(company, 'nobody')).toMatchObject({ people: [], gates: [] })
  })
})

describe('planning settings', () => {
  const planning = { briefs: { system: 'shop', folder: 'reference/briefs/' }, assistant: { name: 'Pip', link: 'https://chat.example.com/pip', people: ['casey'] } }
  it('gives each person only what they may use', () => {
    expect(teamFor({ ...company, planning } as Company, 'Casey').planning).toMatchObject({ mostActiveProjects: 5, assistant: { name: 'Pip', link: 'https://chat.example.com/pip' } })
    const stranger = teamFor({ ...company, planning } as Company, 'nobody').planning
    expect([stranger?.assistant, stranger?.briefs]).toEqual([null, null])
    const admin = company.people.find((p) => p.role === 'admin')!
    expect(teamFor({ ...company, planning } as Company, admin.github).planning?.briefs).toEqual({ system: 'shop', folder: 'reference/briefs' })
  })
})

describe('icons', () => {
  it('gives every system its own, and never one that another system chose', () => {
    const icons = iconsOf([{ id: 'shop' }, { id: 'kitchen' }, { id: 'orders', icon: 'bolt' }])
    expect(icons.get('orders')).toBe('bolt')
    expect(new Set(icons.values()).size).toBe(3)
    // The order they're listed in makes no difference, so everyone sees the same.
    expect(iconsOf([{ id: 'orders', icon: 'bolt' }, { id: 'kitchen' }, { id: 'shop' }])).toEqual(icons)
  })
})

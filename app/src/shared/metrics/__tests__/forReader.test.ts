import { describe, expect, it } from 'vitest'
import type { Company, Person } from '../../company/schema'
import { metricsFor, metricsIn } from '../forReader'

const person = (github: string, role: Person['role'], systems: Person['systems']): Person => ({ github, name: github, role, systems })
const kpi = { metric: 'loaves', name: 'Loaves sold', subSystem: 'baking', target: 40, unit: 'number' as const, better: 'higher' as const }
const system = (id: string, kpis: (typeof kpi)[]): Company['systems'][number] => ({
  id, name: id, repo: `larkspur-bakery/${id}`, color: '#E2572B', manager: 'sam', kpis, subSystems: [{ id: 'baking', name: 'Baking', alsoCalled: [] }],
})
const company: Company = {
  name: 'Larkspur Bakery', timeZone: 'America/Chicago', stalledAfterDays: 5, inbox: null, guardrails: null,
  systems: [system('kitchen', [kpi]), system('orders', [])],
  people: [person('sam', 'admin', 'all'), person('riley', 'manager', ['orders']), person('morgan', 'manager', ['kitchen']), person('casey', 'user', ['kitchen'])],
  approvals: { default: 'manager', gates: [] },
}

describe('who sees a system’s KPIs', () => {
  it('shows them to admins and the system’s managers only', () => {
    const sees = (login: string) => metricsFor(company, 'kitchen', login, [])?.kpis.length ?? null
    expect(['sam', 'Morgan', 'riley', 'casey', 'nobody'].map(sees)).toEqual([1, 1, null, null, null])
  })
  it('has nothing for a system or sub-system without any', () => {
    expect(metricsFor(company, 'orders', 'sam', [])).toBeNull()
    const metrics = metricsFor(company, 'kitchen', 'sam', [])
    expect(metricsIn(metrics, 'shop')).toBeNull()
    expect(metricsIn(metrics, 'baking')?.headline).toMatchObject({ value: null, state: 'no-data', target: 40 })
  })
})

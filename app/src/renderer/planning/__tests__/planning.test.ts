import { describe, expect, it } from 'vitest'
import type { ReviewPlan } from '../../../shared/company/review'
import type { ScorecardMetric } from '../../../shared/api/types'
import type { OpenSystem } from '../../hooks/useEverySystem'
import { stateOf } from '../../scorecard/parts'
import { linkedPath } from '../../utils/links'
import type { WorkItem } from '../../utils/workItems'
import { briefsNow, findBriefs, type Brief } from '../planItems'
import { canPush } from '../pushWork'
import { sortTasks } from '../Tasks'

const system = { id: 'demo' } as OpenSystem
const draft = (path: string) => ({ system, paths: [path] }) as WorkItem

describe('leadership briefs', () => {
  const briefs = (files: string[], drafts: string[]) => findBriefs(system, 'briefs', files, drafts.map(draft))
  const dates = ({ current, next }: { current: Brief | null; next: Brief | null }) => [current?.date, next?.date]
  it('open the published version, even when a draft is left over', () => {
    expect(briefs(['briefs/2026-12-29.md'], ['briefs/2026-12-29.md'])).toMatchObject([{ date: '2026-12-29', item: null }])
  })
  it('show this week’s, then the next one while it’s written', () => {
    const both = briefs(['briefs/2026-12-22.md', 'briefs/2026-12-29.md'], ['briefs/2027-01-05.md'])
    expect(dates(briefsNow(briefs(['briefs/2026-12-29.md'], []), '2026-12-30'))).toEqual(['2026-12-29', undefined])
    expect(dates(briefsNow(both, '2027-01-04'))).toEqual(['2026-12-29', '2027-01-05'])
    expect(dates(briefsNow(briefs(['briefs/2026-12-29.md'], []), '2027-01-20'))).toEqual([undefined, undefined])
  })
})

describe('pushing without a review', () => {
  const plan = (gate: boolean, asks = true): ReviewPlan => ({ approvals: [{ about: 'x', gate, ask: asks ? { login: 'r', name: 'R' } : null, orElse: [] }], others: [], canSkip: false })
  it.each([
    ['manager', ['work/a.md'], plan(false), true], ['admin', ['work/a.md'], plan(false), true], ['user', ['work/a.md'], plan(false), false],
    ['admin', ['work/a.md', 'reference/a.md'], plan(false), false], ['manager', ['workshop/a.md'], plan(false), false], ['manager', ['work/../CLAUDE.md'], plan(false), false],
    ['manager', ['work/a.md'], plan(true), false], ['admin', ['work/a.md'], plan(true), false], ['admin', ['work/a.md'], plan(true, false), true],
    ['admin', [], plan(false), false], ['admin', ['work/a.md'], null, false],
  ] as const)('%s, case %#', (role, files, reviewPlan, may) => expect(canPush(role, [...files], reviewPlan)).toBe(may))
})

describe('small things', () => {
  it('judges a scorecard metric by its newest week, or by where its total should be', () => {
    const metric = (more: object) => ({ better: 'higher', values: [10, 60, null], total: 70, pace: null, weeklyGoal: null, ...more }) as unknown as ScorecardMetric
    const card = { finishedWeeks: 2 }
    expect(stateOf(metric({ weeklyGoal: 100 }), card)).toBe('at-risk')
    expect(stateOf(metric({ pace: 80 }), card)).toBe('near')
    expect(stateOf(metric({ pace: 200 }), card)).toBe('off')
    expect(stateOf(metric({}), card)).toBeNull()
  })
  it('puts tasks without a date last', () => {
    const task = (title: string, due: string | null) => ({ title, status: 'to-do' as const, owners: [], start: null, due, description: '' })
    expect(sortTasks([task('a', null), task('b', '2027-02-01'), task('c', '2027-01-01')], 'due').map(t => t.title)).toEqual(['c', 'b', 'a'])
  })
  it('follows a link from the file it’s in, and never out of the system', () => {
    expect(linkedPath('work/projects/ovens/updates.md', 'drafts/a%20b.md#x')).toBe('work/projects/ovens/drafts/a b.md')
    expect(linkedPath('work/a.md', '../../secret.md')).toBeNull()
  })
})

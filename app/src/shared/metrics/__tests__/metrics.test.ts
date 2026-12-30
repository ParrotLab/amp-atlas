import { describe, expect, it } from 'vitest'
import { aboutOnePerson, judge, progressTo, readResults, subSystemMetrics, summarize, type MetricValue } from '..'

const value = (over: Partial<MetricValue> = {}): MetricValue => ({
  metric: 'on-time-orders', unit: 'percent', window: { from: '2026-03-02', to: '2026-03-08' },
  measuredAt: '2026-03-09T12:00:00Z', source: 'Order book', value: 96, ...over,
})
const kpi = { metric: 'on-time-orders', name: 'Orders delivered on time', subSystem: 'order-desk', target: 95, unit: 'percent' as const, better: 'higher' as const }
const options = { now: new Date('2026-03-09T13:00:00Z'), timeZone: 'America/Chicago' }
const file = (...values: unknown[]) => ({ version: 1, system: 'orders', values })

describe('reading results', () => {
  it('takes a good file as it is', () => {
    expect(readResults(file(value(), value({ value: null }), value({ value: null, error: 'Timed out' }))).results?.values).toHaveLength(3)
  })
  it.each([
    ['a field it doesn’t know', { ...value(), person: 'Casey' }],
    ['a value and an error', value({ error: 'Timed out' })],
    ['a window that ends first', value({ window: { from: '2026-03-08', to: '2026-03-02' } })],
    ['a time with no zone', value({ measuredAt: '2026-03-09T12:00:00' })],
    ['a missing value', { ...value(), value: undefined }],
    ['a made-up date', value({ window: { to: '2026-02-30' } })],
  ])('refuses %s', (_, bad) => {
    const read = readResults(file(value(), bad))
    expect(read.results).toBeNull()
    expect(read.problems.join()).toContain('values.1')
  })
})

describe('metrics about one person', () => {
  const people = [{ github: 'larkspur-casey', name: 'Casey Lin' }]
  it.each([
    [value({ metric: 'casey-lin-orders' }), true],
    [value({ name: 'Orders packed by larkspur-casey' }), true],
    [value({ metric: 'orders-per-person' }), true],
    [value({ name: 'Orders by coach' }), true],
    [value({ name: 'Orders per week' }), false],
    [value({ metric: 'person-hours-saved' }), false],
  ])('%#', (v, refused) => expect(aboutOnePerson({ version: 1, system: 'orders', values: [v] }, people).length > 0).toBe(refused))
})

describe('health', () => {
  it.each([
    [95, 95, 'higher', 'on-target'], [86, 95, 'higher', 'near'], [72, 95, 'higher', 'near'], [71, 95, 'higher', 'at-risk'], [47.5, 95, 'higher', 'at-risk'], [47, 95, 'higher', 'off'],
    [4, 4, 'lower', 'on-target'], [4.4, 4, 'lower', 'near'], [5, 4, 'lower', 'near'], [5.1, 4, 'lower', 'at-risk'], [6.1, 4, 'lower', 'off'], [0, 0, 'lower', 'on-target'], [1, 0, 'lower', 'off'],
  ] as const)('%s against %s, %s is better: %s', (v, target, better, state) => expect(judge(v, target, better)).toBe(state))

  it.each([[50, 100, 'higher', 0.5], [120, 100, 'higher', 1], [8, 4, 'lower', 0.5], [0, 4, 'lower', 1], [0, 0, 'lower', 1], [3, 0, 'lower', 0]] as const)(
    '%s of %s, %s is better, fills %s', (v, target, better, filled) => expect(progressTo(v, target, better)).toBe(filled))

  const state = (values: MetricValue[], over = {}, now = options.now) => summarize({ ...kpi, ...over }, values, { ...options, now }).state

  it('compares the newest finished window, not the one still going', () => {
    const now = value({ window: { from: '2026-03-09', to: '2026-03-15' }, value: 12 })
    expect(summarize(kpi, [now, value()], options)).toMatchObject({ value: 96, state: 'on-target', health: 'on-track' })
  })
  it('uses the company’s day to tell if a window is finished', () => {
    expect(state([value({ measuredAt: '2026-03-09T04:00:00Z' })])).toBe('no-data')
  })
  it('turns grey when the source stops, and keeps the last number', () => {
    expect(summarize(kpi, [value()], { ...options, now: new Date('2026-03-12T12:00:00Z') })).toMatchObject({ value: 96, state: 'old', health: 'none' })
  })
  it('turns grey when the source answers but its weeks stop moving', () => {
    const now = new Date('2026-03-30T12:00:00Z')
    expect(state([value({ measuredAt: now.toISOString() })], {}, now)).toBe('old')
  })
  it('stays current for the whole next week', () => {
    const now = new Date('2026-03-16T12:00:00Z')
    expect(state([value({ measuredAt: now.toISOString() })], {}, now)).toBe('on-target')
  })
  it('expects a 4-week number every week when it has been coming every week', () => {
    const four = [['2026-02-02', '2026-03-01'], ['2026-02-09', '2026-03-08']].map(([from, to]) => value({ window: { from, to } }))
    const on = (day: string) => four.map((v) => ({ ...v, measuredAt: `${day}T12:00:00Z` }))
    expect(state(on('2026-03-16'), {}, new Date('2026-03-16T12:00:00Z'))).toBe('on-target')
    expect(state(on('2026-03-20'), {}, new Date('2026-03-20T12:00:00Z'))).toBe('old')
  })
  it('keeps the last good number and says why the newest reading failed', () => {
    const failed = value({ value: null, error: 'Timed out', measuredAt: '2026-03-09T12:30:00Z' })
    expect(summarize(kpi, [value(), failed], options)).toMatchObject({ value: 96, error: 'Timed out', state: 'on-target' })
  })
  it('doesn’t show an older week when the newest had nothing to count', () => {
    const before = value({ window: { from: '2026-02-23', to: '2026-03-01' } })
    expect(state([before, value({ value: null })])).toBe('no-data')
  })
  it('never compares two different units', () => {
    expect(summarize(kpi, [value({ unit: 'number' })], options)).toMatchObject({ value: null, state: 'no-data', error: expect.stringContaining('percent') })
  })
  it('shows a number with no target in grey', () => expect(state([value()], { target: undefined })).toBe('no-target'))
  it('counts at one moment are finished straight away', () => {
    expect(state([value({ window: { to: '2026-03-09' } })])).toBe('on-target')
  })
})

describe('a sub-system’s metrics', () => {
  const kpis = [kpi, { ...kpi, metric: 'orders', name: 'Orders', target: undefined }, { ...kpi, metric: 'reply-time', subSystem: 'customer-care' }]
  it('leads with its first KPI', () => {
    const got = subSystemMetrics({ kpis }, 'order-desk', [value({ value: 47.5 })], options)
    expect(got).toMatchObject({ headline: { metric: 'on-time-orders' }, progress: 0.5, health: 'at-risk' })
    expect(got.metrics.map((m) => m.metric)).toEqual(['on-time-orders', 'orders'])
  })
  it('covers the whole system, and copes with none', () => {
    expect(subSystemMetrics({ kpis }, null, [], options).metrics).toHaveLength(3)
    expect(subSystemMetrics({ kpis }, 'baking', [], options)).toEqual({ headline: null, progress: 0, health: 'none', metrics: [] })
  })
})

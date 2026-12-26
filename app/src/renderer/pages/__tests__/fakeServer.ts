import { vi } from 'vitest'
import type { Answer, AskServer, InboxQuery, NoAnswer, RunQuery, ServerCalls, ToolCallQuery } from '../../../shared/api/calls'
import type { StopState } from '../../../shared/api/ask'
import type {
  Agent, Costs, DecideRequest, InboxDetails, InboxItemDetail, InboxType, Job, Page, PersonRef, Role, Run, RunEvent, RunSummary, Savings, Scorecard, ScorecardMetric, ToolCall, Usage,
} from '../../../shared/api/types'

/** A made-up company server for Larkspur Bakery. It keeps what's decided, paused and started, like the real one. */
const MINUTE = 60_000
export const minutesAgo = (n: number): string => new Date(Date.now() - n * MINUTE).toISOString()

export const PEOPLE = {
  morgan: { login: 'larkspur-morgan', name: 'Morgan Vale' }, riley: { login: 'larkspur-riley', name: 'Riley Ash' }, casey: { login: 'larkspur-casey', name: 'Casey Lin' },
} satisfies Record<string, PersonRef>
const { morgan, riley, casey } = PEOPLE

const usage = (costUsd: number | null, inputTokens: number | null = 41_200, outputTokens: number | null = 3_100): Usage =>
  ({ model: costUsd === null ? null : 'claude-opus-5-6', inputTokens, outputTokens, cacheReadTokens: 180_000, cacheWriteTokens: 9_000, costUsd, budgetUsd: 5 })

const run = (id: string, title: string, more: Partial<Run>): Run => ({
  id, title, type: 'agent_session', status: 'done', system: 'orders', subSystem: 'customer-care', job: null, agent: 'care-agent',
  startedBy: { kind: 'system', id: 'helpdesk', name: null }, try: 1, maxTries: 1, step: null, createdAt: minutesAgo(30), startedAt: minutesAgo(30), endedAt: minutesAgo(26),
  error: null, source: 'atlas', usage: usage(0.42), summary: null, outputUrl: null, playbooks: [], retryOf: null, retriedBy: null, continues: null, toolCalls: [], inboxItems: [],
  consoleUrl: `https://platform.claude.com/sessions/${id}`, ...more,
})

const item = (id: string, title: string, minutes: number, details: InboxDetails, more: Partial<InboxItemDetail>): InboxItemDetail => ({
  id, type: details.type, status: 'open', title, system: 'orders', subSystem: 'customer-care', asked: [morgan], from: { kind: 'agent', id: 'care-agent', name: 'care-agent' },
  run: null, createdAt: minutesAgo(minutes), dueAt: null, decision: null, closedAt: null, body: '', actions: [], details, result: null, read: true, ...more,
})

const call = (id: string, tool: string, summary: string, minutes: number, more: Partial<ToolCall>): ToolCall => ({
  id, at: minutesAgo(minutes), tool, effect: 'change', outcome: 'worked', by: { kind: 'agent', id: 'care-agent', name: 'care-agent' }, system: 'orders', run: 'run-reply',
  peopleReached: 0, sensitive: false, summary, error: null, inboxItem: null, approvedBy: null, ...more,
})

const WEEKS = Array.from({ length: 13 }, (_, i) => {
  const day = (n: number) => new Date(Date.UTC(2026, 0, 5 + n)).toISOString().slice(0, 10)
  return { from: day(i * 7), to: day(i * 7 + 6) }
})
const metric = (id: string, name: string, finished: (number | null)[], more: Partial<ScorecardMetric> = {}): ScorecardMetric => {
  const known = finished.filter(v => v !== null)
  const total = known.length ? known.reduce((a, b) => a + b, 0) : null
  const goal = more.goal ?? null
  return {
    id, name, unit: 'dollars', better: 'higher', northStar: false, how: 'Everything that was sold.', source: 'the till', goal, weeklyGoal: null, total, state: null,
    values: WEEKS.map((_, i) => finished[i] ?? null), notes: WEEKS.map(() => null), pace: goal && goal * known.length / WEEKS.length, lastRead: { at: minutesAgo(20), error: null }, ...more,
  }
}
/** Four weeks into the bakery's first quarter. */
export const SCORECARD: Scorecard = {
  quarter: { name: 'Q1 2026', from: WEEKS[0].from, to: WEEKS[12].to }, quarters: ['Q1 2026', 'Q4 2025'], weeks: WEEKS, finishedWeeks: 4,
  checking: false,
  metrics: [
    metric('classes', 'Baking classes sold', [2100, 1800, 2600, 3200], { northStar: true, goal: 52_000, state: 'off', how: 'Each class at its full price, on the day it’s booked.' }),
    metric('students', 'New students', [9, 7, 11, 14], { unit: 'number', weeklyGoal: 14, state: 'on-target' }),
    metric('refunds', 'Refunds', [0, 150, 0, 75], { better: 'lower' }),
    metric('flyers', 'Flyers and ads', [400, 380, 410, 0], { better: 'lower', goal: 5200, state: 'on-target' }),
    metric('ai', 'AI cost', [40, 38.4, null, null], { better: 'lower', goal: 520, state: 'on-target', lastRead: { at: minutesAgo(20), error: 'The till didn’t answer.' } }),
  ],
}

const CLOSED: Partial<Record<DecideRequest['action'], InboxItemDetail['status']>> = { reject: 'cancelled', approve: 'decided', answer: 'decided', cannot: 'failed' }

export function createFakeServer({ role = 'admin' as Role, me = morgan as PersonRef, reason = null as NoAnswer | null } = {}) {
  const calls: ToolCall[] = [
    call('c1', 'mcp__desk_mail__send_reply', 'Sent a reply to order 1042 about the late cake', 12, { effect: 'send', peopleReached: 1, approvedBy: riley }),
    call('c2', 'mcp__clickup__update_task', 'Moved “Call the flour mill” to done', 34, { run: 'run-count', by: { kind: 'agent', id: 'desk-agent', name: 'desk-agent' } }),
    call('c3', 'mcp__shop__refund', 'Tried to refund $310.00 to order 1038', 95, { effect: 'pay', outcome: 'stopped', error: 'Refunds over $200 need an admin.' }),
    call('c4', 'mcp__desk_mail__send_all', '', 200, { effect: 'send', outcome: 'failed', peopleReached: 24, error: 'The mail service didn’t answer.' }),
    call('c5', 'mcp__desk_mail__read', 'Read order 1042', 13, { effect: 'read' }),
  ]
  const runs: Run[] = [
    run('run-reply', 'Answer the question about order 1042', {
      job: 'answer', status: 'waiting', endedAt: null, createdAt: minutesAgo(25), startedAt: minutesAgo(25), step: { name: 'Ask for approval', number: 3, total: 4 },
      playbooks: [{ system: 'orders', id: 'customer-care__reply-playbook', name: 'Reply to a customer', version: 'a1' }], toolCalls: calls.filter(c => c.run === 'run-reply'),
      inboxItems: [{ id: 'approve', type: 'approve_action', title: 'Send a reply about the late birthday cake', status: 'open' }, { id: 'old', type: 'approve_action', title: 'Send the holiday hours to regulars', status: 'done' }],
    }),
    run('run-week', 'Plan next week’s bakes', { subSystem: 'order-desk', agent: 'desk-agent', status: 'running', createdAt: minutesAgo(6), startedAt: minutesAgo(6), endedAt: null, startedBy: { kind: 'person', id: riley.login, name: riley.name }, step: { name: 'Count the standing orders', number: 2, total: 5 }, usage: usage(0.18) }),
    run('run-count', 'Daily count', { job: 'count', subSystem: 'order-desk', agent: 'desk-agent', startedBy: { kind: 'system', id: 'schedule', name: null }, createdAt: minutesAgo(40), startedAt: minutesAgo(40), endedAt: minutesAgo(36), summary: 'Counted 214 loaves. Nothing was short.' }),
    run('run-label', 'Sort a new message', { type: 'prompt_step', agent: null, source: 'n8n', startedBy: { kind: 'system', id: 'n8n', name: null }, createdAt: minutesAgo(50), startedAt: minutesAgo(50), endedAt: minutesAgo(49.9), usage: usage(null, null, null), consoleUrl: null }),
    run('run-refund', 'Refund order 1038', { status: 'failed', job: 'answer', try: 2, maxTries: 2, createdAt: minutesAgo(95), startedAt: minutesAgo(95), endedAt: minutesAgo(90), error: 'The shop’s till didn’t answer.', inboxItems: [{ id: 'issue', type: 'agent_issue', title: '“Refund order 1038” didn’t work', status: 'open' }] }),
  ]
  const events: Record<string, RunEvent[]> = {
    'run-reply': ([
      ['request', 'A customer asked about order 1042.', null], ['message', 'I’ll look up the order and what happened to it.', null], ['tool', '', 'mcp__desk_mail__read'], ['tool', '', 'mcp__desk_mail__read'],
      ['tool_result', 'The order book was busy.', null], ['message', 'The cake left late because the oven was down. I’ll offer a free delivery.', null], ['tool', '', 'ask_for_approval'],
    ] as const).map(([type, text, tool], i) => ({ id: `e${i}`, position: i, at: minutesAgo(25 - i * 2), type, text, tool, failed: type === 'tool_result' })),
  }
  const items: InboxItemDetail[] = [
    item('approve', 'Send a reply about the late birthday cake', 11, {
      type: 'approve_action', tool: 'mcp__desk_mail__send_reply', editable: ['subject', 'body'], peopleReached: 1, sensitive: false, adminBecause: null,
      input: { to: ['casey@larkspur.example'], subject: 'Your birthday cake', body: 'Hi Casey,\n\nI’m sorry the cake came late. The next delivery is on us.\n\nLarkspur Bakery' },
    }, { run: 'run-reply', body: 'The cake left an hour late because the oven was down. Our playbook says to offer a **free delivery** when that happens.', actions: ['approve', 'reject'] }),
    item('question', 'Which flour should the count use?', 48, { type: 'needs_input', question: 'The mill sent two kinds this week. Which one goes in the count?', options: ['Stone-ground', 'White', 'Both, added together'] },
      { subSystem: 'order-desk', from: { kind: 'agent', id: 'desk-agent', name: 'desk-agent' }, run: 'run-week', body: 'The delivery note lists **40 kg** of each.', actions: ['answer'] }),
    item('todo', 'Sign the new mill agreement', 180, { type: 'take_action', url: 'https://mill.example/sign/88', linkName: 'the agreement', clickupTask: null },
      { from: { kind: 'person', id: riley.login, name: riley.name }, dueAt: minutesAgo(-60 * 26), body: '1. Open the agreement\n2. Check the price per bag\n3. Sign on the last page', actions: ['done', 'cannot'] }),
    item('issue', '“Refund order 1038” didn’t work', 90, { type: 'agent_issue', agent: 'care-agent', job: 'answer', error: 'The shop’s till didn’t answer.', tries: 2 },
      { run: 'run-refund', read: false, from: { kind: 'system', id: null, name: null }, body: 'The shop’s till didn’t answer.\n\nIt may already have changed or sent something. Check that before you run it again.', actions: ['fix', 'run_again', 'complete', ...(role === 'admin' ? ['pause_agent' as const] : []), 'resolve'] }),
    item('news', 'The spring menu is ready to read', 300, { type: 'notice', url: 'https://larkspur.example/menu' }, { body: 'It has three new breads.', actions: ['mark_read'] }),
    item('news-2', 'Riley published “Shorter opening steps”', 1600, { type: 'notice', url: null }, { subSystem: 'order-desk', from: { kind: 'person', id: riley.login, name: riley.name }, actions: ['mark_read'] }),
    item('old', 'Send the holiday hours to regulars', 2900, { type: 'approve_action', tool: 'mcp__desk_mail__send_all', input: { body: 'We’re closed on the 1st.' }, editable: [], peopleReached: 24, sensitive: false, adminBecause: null },
      { status: 'done', closedAt: minutesAgo(2800), decision: { action: 'approve', text: null, by: riley, at: minutesAgo(2850) }, result: 'Sent to 24 people.' }),
  ]
  const job = (id: string, name: string, more: Partial<Job>): Job => ({
    system: 'orders', id, name, description: null, humanMinutesSaved: null, humanHourlyUsd: null, path: `jobs/${id}.yaml`, agent: 'care-agent', playbooks: ['customer-care__reply-playbook'], trigger: { manual: true }, owner: morgan, project: null, retries: 0, problem: null, paused: null, lastRun: null, nextAt: null, budgetUsd: 5, ...more,
  })
  const jobs: Job[] = [
    job('answer', 'Answer customers', { description: 'Drafts a reply to each question.', humanMinutesSaved: 15, humanHourlyUsd: 40, trigger: { event: 'helpdesk' }, retries: 1, lastRun: runs[0] }),
    job('count', 'Daily count', { agent: 'desk-agent', playbooks: ['order-desk__daily-count-playbook'], trigger: { schedule: '0 7 * * 1-5', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }, owner: riley, budgetUsd: null, lastRun: runs[2] }),
    job('tidy', 'Tidy the order book', { agent: 'desk-agent', playbooks: ['order-desk__tidy-playbook'], problem: 'There’s no playbook called “order-desk__tidy-playbook”.' }),
  ]
  const agents: Agent[] = ['care-agent', 'desk-agent'].map(id => ({ system: 'orders', id, name: id, path: `.claude/agents/${id}.md`, description: '', runMode: 'autonomous', owner: null, playbooks: [], tools: [], paused: null, lastRun: runs.find(r => r.agent === id) }))

  const groupOf = (i: InboxItemDetail): InboxQuery['group'] => i.status !== 'open' ? 'done' : i.type === 'notice' ? 'fyi' : 'needs-me'
  const page = <T,>(all: T[], { limit = 50, cursor }: { limit?: number; cursor?: string }): Page<T> => {
    const from = Number(cursor ?? 0)
    return { items: all.slice(from, from + limit), next: all.length > from + limit ? String(from + limit) : null }
  }
  const forReader = <T extends RunSummary>(r: T): T => {
    if (role === 'admin') return r
    const { usage: _usage, consoleUrl: _console, ...rest } = r as T & { consoleUrl?: string | null }
    return rest as unknown as T
  }
  const find = <T,>(value: T | undefined): T => { if (!value) throw new Error('That isn’t there anymore.'); return value }

  let stopped: StopState['stopped'] = null
  const stop = (): StopState => ({ stopped, runs: runs.filter(r => r.status === 'running' || r.status === 'waiting').length })

  const does: Partial<ServerCalls> = {
    stop,
    stopAll: on => { stopped = on ? { at: minutesAgo(0), by: me } : null; return stop() },
    inbox: q => page(items.filter(i => groupOf(i) === q.group && (!q.type || i.type === q.type) && (!q.system || i.system === q.system)), q),
    inboxCount: () => ({ needsMe: items.filter(i => groupOf(i) === 'needs-me').length, fyi: items.filter(i => groupOf(i) === 'fyi').length }),
    inboxItem: id => find(items.find(i => i.id === id)),
    decide: (id, { action, text }) => {
      const i = find(items.find(x => x.id === id))
      const failed = runs.find(r => r.id === i.run)
      if (failed && action === 'fix') Object.assign(failed, { status: 'running', error: null, endedAt: null })
      if (failed && action === 'complete') Object.assign(failed, { status: 'done', markedDone: { by: me, at: minutesAgo(0), note: null } })
      if (failed && action === 'run_again') {
        const next = run(`${failed.id}-next`, failed.title, { job: failed.job, status: 'queued', startedAt: null, endedAt: null, createdAt: minutesAgo(0), startedBy: { kind: 'person', id: me.login, name: me.name }, usage: usage(null) })
        runs.unshift(next)
        i.startedRun = next.id
      }
      Object.assign(i, { status: CLOSED[action] ?? 'done', actions: [], decision: { action, text: text ?? null, by: me, at: minutesAgo(0) }, closedAt: minutesAgo(0) })
      return i
    },
    markRead: (id, read) => Object.assign(find(items.find(i => i.id === id)), { read }),
    agents: () => agents,
    systemInbox: system => page(items.filter(i => i.status === 'open' && i.system === system), {}),
    agent: (_system, id) => find(agents.find(a => a.id === id)),
    pauseAgent: (_system, id, paused) => Object.assign(find(agents.find(a => a.id === id)), { paused: paused ? { at: minutesAgo(0), by: me } : null }),
    jobs: () => jobs,
    pauseJob: (_system, id, paused) => Object.assign(find(jobs.find(j => j.id === id)), { paused: paused ? { at: minutesAgo(0), by: me } : null }),
    runJob: (_system, id) => {
      const started = run(`run-${id}-now`, find(jobs.find(j => j.id === id)).name, { job: id, status: 'queued', startedAt: null, endedAt: null, createdAt: minutesAgo(0), startedBy: { kind: 'person', id: me.login, name: me.name }, usage: usage(null) })
      runs.unshift(started)
      return started
    },
    runs: (q: RunQuery) => page(runs.filter(r => (!q.status || r.status === q.status) && (!q.type || r.type === q.type) && (!q.agent || r.agent === q.agent) && (!q.job || r.job === q.job)
      && (!q.startedBy || r.startedBy.kind === q.startedBy)).map(forReader), q),
    playbookRuns: ({ system }) => [...new Set(runs.flatMap(r => r.playbooks.map(p => p.id)))].map(playbook => ({
      playbook, runs: runs.filter(r => r.playbooks.some(p => p.system === system && p.id === playbook)).map(r => ({ id: r.id, status: r.status, at: r.createdAt })),
    })),
    run: id => forReader(find(runs.find(r => r.id === id))),
    runEvents: (id, after) => (events[id] ?? []).filter(e => e.position > after),
    cancelRun: id => Object.assign(find(runs.find(r => r.id === id)), { status: 'cancelled', endedAt: minutesAgo(0) }),
    toolCalls: (q: ToolCallQuery) => page(calls.filter(c => (!q.effect || (q.effect === 'not-read' ? c.effect !== 'read' : c.effect === q.effect)) && (!q.tool || c.tool === q.tool)), q),
    savings: ({ from, to }): Savings => ({
      from, to, runs: 148, hours: 29.5, humanUsd: 1180, aiUsd: 76.4, runsWithoutEstimate: 30, runsWithoutCost: 0,
      rows: [
        { system: 'orders', job: 'answer', name: 'Answer customers', runs: 118, minutesPerRun: 15, hourlyUsd: 40, hours: 29.5, humanUsd: 1180, aiUsd: 52.1, runsWithoutCost: 0 },
        { system: 'orders', job: 'count', name: 'Daily count', runs: 30, minutesPerRun: null, hourlyUsd: null, hours: null, humanUsd: null, aiUsd: 24.3, runsWithoutCost: 0 },
      ],
    }),
    scorecard: ({ quarter }) => ({ ...SCORECARD, quarter: { ...SCORECARD.quarter, name: quarter ?? SCORECARD.quarter.name } }),
    checkScorecard: () => ({ ...SCORECARD, checking: true }),
    costs: ({ by, from, to }): Costs => ({
      from, to, totalUsd: 86.4, runsWithoutCost: 12, monthToDateUsd: 61.25, monthlyLimitUsd: 250,
      rows: ({
        playbook: [['orders/customer-care__reply-playbook', 'Reply to a customer', 118, 52.1], ['orders/order-desk__daily-count-playbook', 'Daily count', 30, 24.3], ['orders/customer-care__refund-playbook', 'Refund an order', 9, 10]],
        agent: [['orders/care-agent', 'care-agent', 127, 62.1], ['orders/desk-agent', 'desk-agent', 30, 24.3]], system: [['orders', 'Orders', 157, 86.4]], model: [['claude-opus-5-6', 'claude-opus-5-6', 145, 86.4]],
        'started-by': [['system:helpdesk', 'helpdesk', 118, 52.1], ['system:schedule', 'schedule', 30, 24.3], ['person:larkspur-riley', 'Riley Ash', 9, 10]], day: [],
      } as Record<string, [string, string, number, number][]>)[by].map(([key, name, runs, costUsd]) => ({ key, name, runs, costUsd, inputTokens: runs * 21_000, outputTokens: runs * 1_900 })),
    }),
  }

  let down = reason
  const ask = vi.fn(async (name: keyof ServerCalls, ...args: unknown[]): Promise<Answer<unknown>> => {
    if (down) return { ok: false, reason: down, error: down === 'offline' ? 'Atlas can’t reach your company’s server.' : 'Atlas isn’t connected to a server yet.' }
    try { return { ok: true, value: structuredClone((does[name] as (...a: unknown[]) => unknown)(...args)) } } catch (error) { return { ok: false, reason: 'not_found', error: (error as Error).message } }
  })
  return {
    /** Its answers, for a test to replace. */
    does,
    ask: ask as unknown as AskServer & typeof ask, items, runs, jobs, agents, calls,
    fail: (next: NoAnswer | null) => { down = next },
    add: (id: string, title: string, details: InboxDetails, more: Partial<InboxItemDetail> = {}) => { items.push(item(id, title, 1, details, more)) },
    ofType: (type: InboxType) => items.filter(i => i.type === type),
  }
}

/** The bakery's own files, to go with the server's ids. */
export const ORDERS: Record<string, string> = {
  '.claude/skills/customer-care__reply-playbook/SKILL.md': '---\ndescription: Answers what a customer asked\nrun-mode: autonomous\n---\n# Reply to a customer\n',
  '.claude/skills/customer-care__refund-playbook/SKILL.md': '---\ndescription: Pays a customer back\n---\n# Refund an order\n',
  '.claude/skills/order-desk__daily-count-playbook/SKILL.md': '---\ndescription: Counts the loaves\nrun-mode: autonomous\n---\n# Daily count\n',
  '.claude/agents/care-agent.md': '---\ndescription: Looks after customers\nskills: customer-care__reply-playbook, customer-care__refund-playbook\nrun-mode: autonomous\ntools: Read, mcp__desk_mail\n---\n',
  '.claude/agents/desk-agent.md': '---\ndescription: Runs the order desk\nskills: order-desk__daily-count-playbook\nrun-mode: autonomous\n---\n',
}
export const ORDERS_ABOUT = {
  summary: 'Every order, from the first question to the thank-you.', color: '#A34A00', manager: riley.login,
  subSystems: [{ id: 'customer-care', name: 'Customer care', manager: morgan.login, alsoCalled: [] }, { id: 'order-desk', name: 'Order desk', manager: riley.login, alsoCalled: [] }],
}
export const TEAM = { stalledAfterDays: 7, jobsNeedProject: false, gates: [], people: Object.values(PEOPLE).map(p => ({ ...p, role: p === casey ? 'user' as const : 'admin' as const, systems: ['orders'] })) }

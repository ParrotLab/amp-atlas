import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import type { SystemAbout } from '../../../shared/company/about'
import type { MetricValue, SystemMetrics } from '../../../shared/metrics'
import { ToastProvider } from '../../components/Toast'
import { CompanyContext } from '../../hooks/useCompany'
import { forgetEverySystem } from '../../hooks/useEverySystem'
import { forgetMetrics } from '../../hooks/useMetrics'
import { forgetWork } from '../../hooks/useWork'
import { saveSystems } from '../../utils/systemStore'
import AgentPage from '../AgentPage'
import CompanyMap from '../CompanyMap'
import Home from '../Home'
import People from '../People'
import SubSystem from '../SubSystem'
import Work from '../Work'
import { createFakeApi, folderOf, ROOT } from './fakeApi'

const DAY = 86_400_000
// One moment for all of them, so things from the same day keep their order.
const NOW = Date.now()
const ago = (days: number) => new Date(NOW - days * DAY).toISOString()
const COUNT = '.claude/skills/baking__count-loaves-playbook/SKILL.md'

const review = (number: number, title: string, author: string, more: object = {}) => ({
  number, title, draft: false, author: { login: author, name: author }, headRefName: `draft/r${number}`, reviewState: 'in_review',
  requestedReviewers: [], createdAt: ago(1), updatedAt: ago(1), files: [COUNT], changedFiles: 1, reviewDetails: [], url: '', ...more,
})

const ABOUT: SystemAbout = {
  summary: 'Bread and the shop.', color: '#A34A00', icon: 'rocket', manager: 'riley',
  subSystems: [{ id: 'baking', name: 'Baking', manager: 'riley', alsoCalled: [] }, { id: 'shop', name: 'Shop', manager: 'sam', alsoCalled: [] }],
}

let api: ReturnType<typeof createFakeApi>['api']

beforeEach(() => {
  localStorage.clear()
  forgetEverySystem()
  forgetWork()
  forgetMetrics()
  Element.prototype.scrollIntoView = () => {}
  saveSystems([{ id: 'demo', name: 'Demo System', folderPath: ROOT, icon: 'book', gradient: '' }])
  const fake = createFakeApi()
  api = fake.api
  Object.assign(fake.world.branches.main, {
    [COUNT]: '---\ndescription: Counts what came out of the oven\nrun-mode: autonomous\n---\n',
    '.claude/skills/baking__plan-week-playbook/SKILL.md': '---\ndescription: Plans\nowner: Casey Lin\n---\n',
    '.claude/skills/shop__open-shop-sop/SKILL.md': '---\ndescription: Unlock the door\n---\n',
    '.claude/agents/baking-agent.md': '---\ndescription: Bakes\nskills: baking__count-loaves-playbook, baking__lost-playbook\nrun-mode: autonomous\ntools: Read, mcp__slack\n---\n',
  })
  const read = api.system.read.getMockImplementation()!
  api.system.read.mockImplementation(async folder => ({ ...await read(folder), about: ABOUT }))
  api.company.team.mockResolvedValue({
    stalledAfterDays: 7, jobsNeedProject: false, gates: [{ name: 'Money', why: 'Prices change what people pay.', systems: ['demo'], approvers: ['riley'] }],
    people: [
      { login: 'riley', name: 'Riley Stone', role: 'manager', systems: ['demo'] },
      { login: 'sam', name: 'Sam', role: 'manager', systems: ['demo'] },
      { login: 'casey', name: 'Casey Lin', role: 'user', systems: ['demo'] },
    ],
  })
  api.system.work.mockResolvedValue({
    ok: true,
    drafts: [{ branch: 'draft/new-rota', files: ['.claude/skills/shop__open-shop-sop/SKILL.md'], changedAt: ago(9) }, { branch: 'draft/loaf-sizes', files: [COUNT], changedAt: ago(0) }],
    projects: [{ path: 'work/baking/projects/sourdough', open: 'work/baking/projects/sourdough/README.md', name: 'Sourdough', owner: 'Riley', state: null, approved: true, changedAt: ago(10) }],
    published: [{ id: 'p1', title: 'Shorter opening steps', by: 'sam', at: ago(2), files: ['.claude/skills/shop__open-shop-sop/SKILL.md'] }, { id: 'p2', title: 'Old change', by: 'sam', at: ago(20), files: [] }],
  })
  api.git.listPRs.mockResolvedValue({ ok: true, prs: [
    review(4, 'Count rolls too', 'riley', { requestedReviewers: ['casey'] }),
    review(5, 'Fix the oven time', 'casey', { reviewState: 'approved' }),
    review(6, 'Label the flour', 'sam', { requestedReviewers: ['riley'] }),
  ] })
  ;(window as unknown as { api: unknown }).api = api
})
afterEach(cleanup)

const Where = () => { const { pathname, search } = useLocation(); return <output aria-label="Address">{pathname + search}</output> }
const where = () => screen.getByLabelText('Address').textContent

function open(path: string, role: 'user' | 'manager' | 'admin' = 'manager', login = 'casey') {
  api.auth.identity.mockResolvedValue({ identity: { login, name: '', avatarUrl: '' } })
  const membership = { repo: '', company: 'Larkspur Bakery', person: { login, name: login, role }, systems: [], closed: [] }
  render(
    <CompanyContext value={{ membership, progress: null, updating: false, updatedAt: null, sync: vi.fn() }}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/map/:systemId?" element={<CompanyMap />} />
            <Route path="/work/:tab?" element={<Work />} />
            <Route path="/people/:login?" element={<People />} />
            <Route path="/agent/:systemId/:agentId" element={<AgentPage />} />
            <Route path="/system/:systemId/sub/:subId/:tab?" element={<SubSystem />} />
            <Route path="*" element={null} />
          </Routes>
          <Where />
        </MemoryRouter>
      </ToastProvider>
    </CompanyContext>,
  )
}
const card = async (name: string | RegExp) => within(await screen.findByRole('region', { name }))

describe('the work board', () => {
  it('puts each piece of work in one column, and stalled work only in Stalled', async () => {
    open('/work')
    const titles = async (column: string) => (await card(column)).queryAllByRole('listitem').map(li => li.querySelector('b')?.textContent)
    expect(await titles('Draft')).toEqual(['Loaf sizes'].map(t => expect.stringMatching(new RegExp(t, 'i'))))
    expect(await titles('In review')).toEqual(['Count rolls too', 'Label the flour'])
    expect(await titles('Ready to publish')).toEqual(['Fix the oven time'])
    expect(await titles('Stalled')).toEqual([expect.stringMatching(/new rota/i)])
    expect(await titles('Published this week')).toEqual(['Shorter opening steps'])
  })

  it('gets what others published in every system, and then shows it', async () => {
    const before = await api.system.work(ROOT)
    let arrive = (_: { ok: boolean; updated: boolean }) => {}
    api.git.refreshMain.mockImplementationOnce(() => new Promise(done => { arrive = done }))
    open('/work/projects')
    expect(await screen.findByRole('row', { name: /Sourdough.*No change in 10 days/ })).toBeTruthy()
    expect(api.git.refreshMain).toHaveBeenCalledExactlyOnceWith(ROOT)
    api.system.work.mockResolvedValue({ ...before, projects: before.projects.map(p => ({ ...p, state: 'done' as const })) })
    arrive({ ok: true, updated: true })
    // Finished ones leave the list, and are still there behind the filter.
    await waitFor(() => expect(screen.queryByRole('row', { name: /Sourdough/ })).toBeNull())
    await userEvent.click(screen.getByRole('button', { name: 'Done 1' }))
    expect(await screen.findByRole('row', { name: /Sourdough.*Done/ })).toBeTruthy()
  })

  it('can show only your own, and says when GitHub couldn’t be reached', async () => {
    api.git.listPRs.mockResolvedValue({ ok: false, prs: [] })
    open('/work')
    expect(await screen.findByText(/couldn’t reach GitHub/)).toBeTruthy()
    cleanup(); forgetWork()
    api.git.listPRs.mockResolvedValue({ ok: true, prs: [review(6, 'Label the flour', 'sam')] })
    open('/work')
    await screen.findByText('Label the flour')
    await userEvent.click(screen.getByRole('button', { name: 'Mine' }))
    expect(screen.queryByText('Label the flour')).toBeNull()
  })

  it('opens a draft in its own folder, and someone else’s work as a review', async () => {
    open('/work')
    await userEvent.click(await screen.findByRole('button', { name: /new rota/i }))
    await waitFor(() => expect(where()).toBe('/system/demo'))
    expect(api.drafts.open).toHaveBeenCalledWith(ROOT, 'draft/new-rota')
    expect(folderOf('draft/new-rota')).toContain('new-rota')
    cleanup()
    open('/work')
    await userEvent.click(await screen.findByRole('button', { name: /Label the flour/ }))
    expect(where()).toBe('/review/demo/6')
  })
})

describe('a sub-system’s page', () => {
  it('shows who runs what, and only its own work', async () => {
    open('/system/demo/sub/baking')
    const runs = await card('How it runs')
    expect(runs.getByRole('link', { name: /Baking agent/ }).getAttribute('href')).toBe('/agent/demo/baking-agent')
    expect(runs.getByText('Count loaves')).toBeTruthy()
    expect(runs.queryByText('Open shop')).toBeNull()
    const people = await card('People')
    expect(people.getByText('Riley Stone')).toBeTruthy()
    expect(people.getByText('Casey Lin')).toBeTruthy()
    const work = await card('Work in flight')
    expect(await work.findByText('Count rolls too')).toBeTruthy()
    expect(work.queryByText(/new rota/i)).toBeNull()
  })

  it('goes back to the system when the sub-system no longer exists', async () => {
    open('/system/demo/sub/pastry')
    await waitFor(() => expect(where()).toBe('/system/demo'))
  })
})

describe('a sub-system’s metrics', () => {
  const day = (back: number) => ago(back).slice(0, 10)
  const week = (back: number, metric: string, value: number | null, more: object = {}) => ({
    metric, unit: 'number' as const, window: { from: day(back + 6), to: day(back) }, measuredAt: ago(back - 1), source: 'Demo dashboard', value, ...more,
  })
  const show = async (values: MetricValue[], lastRead: { at: string; error: string | null } | null = null) => {
    const kpi = { subSystem: 'baking', unit: 'number' as const, better: 'higher' as const }
    const metrics: SystemMetrics = {
      timeZone: 'UTC',
      kpis: [{ ...kpi, metric: 'loaves', name: 'Loaves sold', target: 40 }, { ...kpi, metric: 'rolls', name: 'Rolls sold', target: 100 }],
    }
    const read = api.system.read.getMockImplementation()!
    api.system.read.mockImplementation(async folder => ({ ...await read(folder), id: 'kitchen', metrics }))
    api.server.ask.mockImplementation(async call => call === 'metrics' ? { ok: true, value: { system: 'kitchen', values, lastRead } } : { ok: false, reason: 'offline', error: '' })
  }

  it('shows each number with its goal, and how it has moved', async () => {
    await show([week(9, 'loaves', 30), week(2, 'loaves', 46), week(2, 'rolls', 50)])
    open('/system/demo/sub/baking')
    const loaves = await card('Loaves sold')
    expect(await loaves.findByText('46')).toBeTruthy()
    expect(loaves.getByText('On target')).toBeTruthy()
    expect(loaves.getByText(/Goal 40 or more/)).toBeTruthy()
    expect((await card('Rolls sold')).getByText('Off target')).toBeTruthy()
    await userEvent.click(screen.getByRole('link', { name: 'Metrics' }))
    const table = within((await card('Loaves sold')).getByRole('table'))
    expect(table.getAllByRole('cell').map(c => c.textContent).filter((_, i) => i % 2)).toEqual(['46', '30'])
    expect((await card('Rolls sold')).queryByRole('table')).toBeNull()
  })

  it('puts the numbers and goals on the sub-systems in the map, and keeps the system’s color whatever they say', async () => {
    await show([week(2, 'loaves', 46), week(2, 'rolls', 50)])
    open('/map/demo')
    const baking = within(await screen.findByRole('button', { name: /^Baking, sub-system, .*Loaves sold 46, on target, Rolls sold 50, off target$/ }))
    expect(baking.getByText('Goal 40 or more')).toBeTruthy()
    expect(baking.getByText('50')).toBeTruthy()
  })

  it('says it’s waiting until there’s a number, and never makes one up', async () => {
    await show([])
    open('/system/demo/sub/baking')
    const loaves = await card('Loaves sold')
    expect(loaves.getByText('Waiting for the first number')).toBeTruthy()
    expect(loaves.queryByText('0')).toBeNull()
  })

  it('asks once for a whole page, keeps the numbers when the server can’t be reached, and drops ones no longer allowed', async () => {
    await show([week(2, 'loaves', 46)])
    open('/map')
    const map = within(await screen.findByRole('group', { name: 'Company map' }))
    const withNumber = { name: /Loaves sold 46/ }
    await map.findByRole('button', withNumber)
    const asked = () => api.server.ask.mock.calls.filter(([call]) => call === 'metrics')
    expect(asked()).toHaveLength(1)
    expect(asked()[0][1]).toBe('kitchen')

    const later = vi.spyOn(Date, 'now')
    const answer = async (minutes: number, reason: string, times: number) => {
      later.mockReturnValue(new Date().getTime() + minutes * 60_000)
      api.server.ask.mockResolvedValue({ ok: false, reason, error: 'No.' })
      cleanup()
      open('/map')
      await waitFor(() => expect(asked()).toHaveLength(times))
      await screen.findByRole('group', { name: 'Company map' })
    }
    await answer(11, 'offline', 2)
    expect(screen.getByRole('button', withNumber)).toBeTruthy()
    await answer(22, 'not_allowed', 3)
    await waitFor(() => expect(screen.queryByRole('button', withNumber)).toBeNull())
    later.mockRestore()
  })

  it('says when a system’s numbers couldn’t be read at all', async () => {
    await show([], { at: ago(0), error: 'The dashboard refused the key.' })
    open('/system/demo/sub/baking/metrics')
    expect(await screen.findByText(/The dashboard refused the key/)).toBeTruthy()
  })

  it('says why the newest reading failed, beside the last good number', async () => {
    await show([week(9, 'loaves', 30), week(2, 'loaves', null, { error: 'The till was offline.' })])
    open('/system/demo/sub/baking/metrics')
    const loaves = await card('Loaves sold')
    expect(await loaves.findByText('30')).toBeTruthy()
    expect(loaves.getByText(/The till was offline/)).toBeTruthy()
  })

  it('shows them on the map, and leaves everything out where there are none', async () => {
    await show([week(2, 'loaves', 46)])
    open('/map')
    const map = within(await screen.findByRole('group', { name: 'Company map' }))
    await userEvent.click(await map.findByRole('button', { name: 'Baking, sub-system, in Demo System, Loaves sold 46, on target' }))
    expect(within(screen.getByRole('list', { name: 'Metrics' })).getAllByRole('listitem')).toHaveLength(2)
    await userEvent.click(map.getByRole('button', { name: 'Shop, sub-system, in Demo System' }))
    expect(screen.queryByRole('list', { name: 'Metrics' })).toBeNull()
    cleanup()
    open('/system/demo/sub/shop')
    await card('How it runs')
    expect(screen.queryByRole('link', { name: 'Metrics' })).toBeNull()
  })
})

describe('people and agents', () => {
  it('shows what someone looks after, works on, approves, and has waiting', async () => {
    open('/people/riley', 'admin')
    const top = await card('Riley Stone')
    expect(top.getByText(/works in|Manager/)).toBeTruthy()
    expect((await card('Looks after')).getByText('Baking')).toBeTruthy()
    // Riley runs the system, but the shop was given to Sam.
    expect((await card('Looks after')).queryByText('Shop')).toBeNull()
    expect((await card('Approves')).getByText('Money')).toBeTruthy()
    expect(await (await card('Working on')).findByText('Sourdough')).toBeTruthy()
    expect(await (await card('Waiting on Riley')).findByText('Label the flour')).toBeTruthy()
  })

  it('says when an agent’s instructions name a playbook that isn’t there', async () => {
    open('/agent/demo/baking-agent')
    expect((await card('Playbooks Atlas can’t find')).getByText('baking__lost-playbook')).toBeTruthy()
    expect((await card('Tools')).getByText('Slack')).toBeTruthy()
  })
})

describe('the company map', () => {
  it('can be walked through and opened with the keyboard', async () => {
    open('/map')
    const map = within(await screen.findByRole('group', { name: 'Company map' }))
    const nodes = map.getAllByRole('button').filter(b => b.dataset.key)
    // One stop with Tab, then the arrow keys.
    expect(nodes.filter(n => n.tabIndex === 0)).toHaveLength(1)
    const system = nodes.find(n => n.dataset.key === 's demo')!
    system.focus()
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('complementary', { name: 'Demo System' })).toBeTruthy()
    await userEvent.keyboard('{ArrowUp}')
    expect(document.activeElement).not.toBe(system)
    system.focus()
    await userEvent.keyboard('{Enter}')
    expect(where()).toBe('/map/demo')
  })

  it('reads as a list with everything in it, and remembers that choice', async () => {
    open('/map')
    await screen.findByRole('group', { name: 'Company map' })
    await userEvent.click(screen.getByRole('button', { name: 'Show as a list' }))
    const list = await card('Demo System')
    for (const name of ['Count loaves', 'Plan week', 'Open shop', 'Baking agent']) expect(list.getByText(name)).toBeTruthy()
    cleanup()
    open('/map/demo')
    expect(await screen.findByRole('button', { name: 'Show as a map' })).toBeTruthy()
  })
})

describe('Home', () => {
  it('starts with what needs a person, and shows a user their drafts and playbooks', async () => {
    open('/', 'user')
    const needs = await card('Needs you · 2')
    expect(needs.queryByText('Label the flour')).toBeNull()
    await userEvent.click(needs.getByRole('button', { name: 'Review: Count rolls too' }))
    expect(where()).toBe('/review/demo/4')
    cleanup()
    open('/', 'user')
    expect((await card('Your drafts')).getByText(/loaf sizes/i)).toBeTruthy()
    expect((await card('Your playbooks')).getByText('Plan week')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Company map' })).toBeNull()
  })

  it('shows a manager what they run and their agents', async () => {
    open('/', 'manager', 'riley')
    const runs = await card('What you run')
    expect(runs.getByText('Baking')).toBeTruthy()
    expect(runs.queryByText('Shop')).toBeNull()
    expect((await card('Your agents')).getByText('Baking agent')).toBeTruthy()
    expect((await card('Company map')).getByRole('link', { name: 'Open the company map' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Your playbooks' })).toBeNull()
  })

  it('says so when nothing needs them', async () => {
    api.git.listPRs.mockResolvedValue({ ok: true, prs: [] })
    open('/', 'user')
    expect(await screen.findByText('You’re all caught up.')).toBeTruthy()
  })
})

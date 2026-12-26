import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import yaml from 'js-yaml'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import type { Role } from '../../../shared/api/types'
import { ToastProvider } from '../../components/Toast'
import { CompanyContext } from '../../hooks/useCompany'
import { forgetEverySystem } from '../../hooks/useEverySystem'
import { forgetServer, serverChanged } from '../../hooks/useServer'
import { forgetWork } from '../../hooks/useWork'
import JobPage from '../../operations/JobPage'
import RunPage from '../../operations/RunPage'
import { toCsv } from '../../operations/csv'
import ScorecardPage from '../../scorecard/ScorecardPage'
import { saveSystems } from '../../utils/systemStore'
import AgentPage from '../AgentPage'
import Home from '../Home'
import Inbox from '../Inbox'
import Agents from '../Agents'
import Operations from '../Operations'
import People from '../People'
import Work from '../Work'
import { createFakeApi, ROOT } from './fakeApi'
import { createFakeServer, ORDERS, ORDERS_ABOUT, PEOPLE, TEAM } from './fakeServer'

let api: ReturnType<typeof createFakeApi>['api']
let world: ReturnType<typeof createFakeApi>['world']
let server: ReturnType<typeof createFakeServer>

beforeEach(() => {
  localStorage.clear()
  forgetEverySystem(); forgetWork(); forgetServer()
  Element.prototype.scrollIntoView = () => {}
  saveSystems([{ id: 'demo', name: 'Orders', folderPath: ROOT, icon: 'book', gradient: '' }])
  ;({ api, world } = createFakeApi())
  Object.assign(world.branches.main, ORDERS)
  const read = api.system.read.getMockImplementation()!
  api.system.read.mockImplementation(async folder => ({ ...await read(folder), id: 'orders', about: ORDERS_ABOUT }) as never)
  api.company.team.mockResolvedValue(TEAM)
  api.auth.identity.mockResolvedValue({ identity: { login: PEOPLE.morgan.login, name: PEOPLE.morgan.name, avatarUrl: '' } })
  ;(window as unknown as { api: unknown }).api = api
})
afterEach(cleanup)

const Where = () => { const { pathname, search } = useLocation(); return <output aria-label="Address">{pathname + search}</output> }
const where = () => screen.getByLabelText('Address').textContent
const asked = (call: string) => server.ask.mock.calls.filter(([name]) => name === call).map(([, ...args]) => args)

function open(path: string, role: Role = 'admin', connected = true) {
  server = createFakeServer({ role })
  if (connected) api.server.ask = server.ask as never
  const membership = { repo: '', company: 'Larkspur Bakery', person: { login: PEOPLE.morgan.login, name: PEOPLE.morgan.name, role }, systems: [{ id: 'orders', name: 'Orders', repo: '', color: '#A34A00', icon: 'rocket' as const, subSystems: 2, manager: '' }], closed: [] }
  render(
    <CompanyContext value={{ membership, progress: null, updating: false, updatedAt: null, sync: vi.fn() }}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/scorecard" element={<ScorecardPage />} />
            <Route path="/inbox/:itemId?" element={<Inbox />} />
            <Route path="/operations/:tab?" element={<Operations />} />
            <Route path="/operations/jobs/:system/:jobId" element={<JobPage />} />
            <Route path="/operations/runs/:runId" element={<RunPage />} />
            <Route path="/people/:login?" element={<People />} />
            <Route path="/work/:tab?" element={<Work />} />
            <Route path="/agents" element={<Agents />} />
            <Route path="/agent/:systemId/:agentId" element={<AgentPage />} />
            <Route path="*" element={null} />
          </Routes>
          <Where />
        </MemoryRouter>
      </ToastProvider>
    </CompanyContext>,
  )
}
const list = async () => within(await screen.findByRole('region', { name: 'Inbox list' }))
const titles = async () => (await list()).queryAllByRole('button').flatMap(b => b.className.startsWith('inbox-row') ? b.querySelector('b')!.textContent : [])
const detail = async (name: string | RegExp) => within(await screen.findByRole('region', { name }))
const press = (key: string) => fireEvent.keyDown(document.body, { key })
const rows = async (name: string) => within(await screen.findByRole('table', { name })).getAllByRole('row').slice(1).map(r => r.textContent)

describe('the inbox', () => {
  it('has what needs an answer, what’s only news, and what’s done', async () => {
    open('/inbox')
    await waitFor(async () => expect(await titles()).toEqual(['Send a reply about the late birthday cake', 'Which flour should the count use?', 'Sign the new mill agreement', '“Refund order 1038” didn’t work']))
    expect(await (await list()).findByText('Orders › Customer care · Care agent')).toBeTruthy()
    await userEvent.click(await screen.findByRole('button', { name: 'FYI 2' }))
    await waitFor(async () => expect(await titles()).toContain('The spring menu is ready to read'))
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(await (await detail(/holiday hours/)).findByText('Sent to 24 people.')).toBeTruthy()
    expect((await detail(/holiday hours/)).queryByRole('button', { name: /Approve/ })).toBeNull()
  })

  it('moves with j and k, and e closes only what doesn’t need an answer', async () => {
    open('/inbox')
    await detail(/late birthday cake/)
    press('e')
    expect(await screen.findByText(/needs a decision/)).toBeTruthy()
    expect(asked('decide')).toEqual([])
    press('j'); press('j')
    await detail('Sign the new mill agreement')
    press('k')
    await detail(/Which flour/)
    press('j')
    await detail('Sign the new mill agreement')
    press('e')
    await waitFor(() => expect(asked('decide')).toEqual([['todo', { action: 'done' }]]))
    // On to the next one, and this one is gone.
    await detail(/didn’t work/)
    await waitFor(async () => expect(await titles()).not.toContain('Sign the new mill agreement'))
  })

  it('leaves the keys alone while someone types', async () => {
    open('/inbox')
    await userEvent.type(await (await detail(/late birthday cake/)).findByLabelText(/Note to the agent/), 'jeek')
    expect(where()).toBe('/inbox')
    expect(asked('decide')).toEqual([])
  })

  it('approves an action exactly as shown, or with what was changed', async () => {
    open('/inbox/approve')
    const it = await detail(/late birthday cake/)
    expect(it.getByText('1 person')).toBeTruthy()
    expect(it.getByText(/The next delivery is on us/)).toBeTruthy()
    expect(it.getByText('casey@larkspur.example')).toBeTruthy()
    await userEvent.click(it.getByRole('button', { name: 'Edit first' }))
    await userEvent.type(it.getByLabelText('Subject'), ' (sorry)')
    expect(it.queryByLabelText(/^To/)).toBeNull() // who it goes to can't be changed
    await userEvent.click(it.getByRole('button', { name: 'Approve with your changes' }))
    await waitFor(() => expect(asked('decide')).toEqual([['approve', { action: 'approve', edits: { subject: 'Your birthday cake (sorry)' } }]]))
  })

  it('sends an action back only with a note', async () => {
    open('/inbox/approve')
    const it = await detail(/late birthday cake/)
    await userEvent.click(it.getByRole('button', { name: 'Send back with a note' }))
    expect(asked('decide')).toEqual([])
    await userEvent.type(it.getByLabelText(/Note to the agent/), 'Say when it will arrive')
    await userEvent.click(it.getByRole('button', { name: 'Send back with a note' }))
    await waitFor(() => expect(asked('decide')).toEqual([['approve', { action: 'reject', text: 'Say when it will arrive' }]]))
  })

  it('answers a question with one of the choices or in other words', async () => {
    open('/inbox/question')
    const it = await detail(/Which flour/)
    expect((it.getByRole('button', { name: 'Send answer' }) as HTMLButtonElement).disabled).toBe(true)
    await userEvent.click(it.getByRole('radio', { name: 'White' }))
    await userEvent.type(it.getByLabelText(/your own words/), 'Only the rye')
    expect((it.getByRole('radio', { name: 'White' }) as HTMLInputElement).checked).toBe(false)
    await userEvent.click(it.getByRole('button', { name: 'Send answer' }))
    await waitFor(() => expect(asked('decide')).toEqual([['question', { action: 'answer', text: 'Only the rye' }]]))
  })

  it('says who was faster, and shows what they decided', async () => {
    open('/inbox/issue')
    await detail(/didn’t work/)
    const real = server.ask.getMockImplementation()!
    server.ask.mockImplementation(async (name, ...args) => {
      if (name !== 'decide') return real(name, ...args)
      Object.assign(server.items.find(i => i.id === 'issue')!, { status: 'done', actions: [], decision: { action: 'resolve', text: null, by: PEOPLE.riley, at: new Date().toISOString() } })
      return { ok: false, reason: 'already_decided', error: 'Riley Ash already closed this.' }
    })
    await userEvent.click((await detail(/didn’t work/)).getByRole('button', { name: 'Send a fix and resume' }))
    await userEvent.type((await detail(/didn’t work/)).getByLabelText(/What should the agent do differently/), 'Again{Enter}')
    await userEvent.click((await detail(/didn’t work/)).getByRole('button', { name: 'Send and resume' }))
    expect(await screen.findByText('Riley Ash already closed this.')).toBeTruthy()
    expect(await (await detail(/didn’t work/)).findByText('Riley Ash closed this')).toBeTruthy()
  })

  it('marks all the news done', async () => {
    open('/inbox')
    await userEvent.click(await screen.findByRole('button', { name: 'Mark all FYI done' }))
    expect(await screen.findByText('Marked 2 updates as done.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Mark all FYI done' })).toBeNull())
    expect(server.items.filter(i => i.status === 'open' && i.type !== 'notice')).toHaveLength(4)
  })

  const choose = async (of: ReturnType<typeof within>, name: string) => {
    await userEvent.click(await of.findByRole('button', { name: 'More choices' }))
    await userEvent.click(of.getByRole('menuitem', { name }))
  }

  it('sends a fix, and the same run carries on', async () => {
    open('/inbox/issue')
    const it = await detail(/didn’t work/)
    // The server repeats the error in its text. People read it once.
    expect(it.getAllByText(/The shop’s till didn’t answer/)).toHaveLength(1)
    expect(it.getByText(/may already have changed or sent something/)).toBeTruthy()
    await userEvent.click(it.getByRole('button', { name: 'Send a fix and resume' }))
    const send = it.getByRole('button', { name: 'Send and resume' }) as HTMLButtonElement
    expect(send.disabled).toBe(true)
    await userEvent.type(it.getByLabelText(/What should the agent do differently/), 'Use the till in the back')
    await userEvent.click(send)
    expect(asked('decide')).toEqual([['issue', { action: 'fix', text: 'Use the till in the back' }]])
    expect(await it.findByText('You sent a fix')).toBeTruthy()
    // It's done, but stays on screen, because there's something to watch.
    await userEvent.click(it.getByRole('button', { name: 'Watch the run' }))
    expect(where()).toBe('/operations/runs/run-refund')
  })

  it('restarts it as a new run, and links to that one', async () => {
    open('/inbox/issue')
    const it = await detail(/didn’t work/)
    await choose(it, 'Restart the run')
    expect(asked('decide')).toEqual([['issue', { action: 'run_again' }]])
    await userEvent.click(await it.findByRole('button', { name: 'Watch the new run' }))
    expect(where()).toBe('/operations/runs/run-refund-next')
  })

  it.each([['Mark the run as complete', 'complete'], ['Do nothing', 'resolve'], ['Pause the agent', 'pause_agent']])('“%s” is done with it, and goes on to the next', async (name, action) => {
    open('/inbox/issue')
    await choose(await detail(/didn’t work/), name)
    expect(asked('decide')).toEqual([['issue', { action }]])
    await waitFor(() => expect(where()).toBe('/inbox/todo'))
  })

  it('says why a run can’t be resumed, and starts with the next best choice', async () => {
    open('/inbox/issue')
    Object.assign(server.items.find(i => i.id === 'issue')!, { actions: ['run_again', 'complete', 'resolve'], resumeProblem: 'It failed too long ago to resume.' })
    serverChanged()
    const it = await detail(/didn’t work/)
    expect(await it.findByRole('button', { name: 'Restart the run' })).toBeTruthy()
    await userEvent.click(it.getByRole('button', { name: 'More choices' }))
    const fix = it.getByRole('menuitem', { name: 'Send a fix and resume' }) as HTMLButtonElement
    expect(fix.disabled).toBe(true)
    expect(fix.textContent).toContain('It failed too long ago to resume.')
    await userEvent.keyboard('{Escape}')
    expect(it.queryByRole('menu')).toBeNull()
  })

  it('counts an item as read once it’s opened, and can put that back without deciding anything', async () => {
    open('/inbox')
    const row = async () => within(await screen.findByRole('button', { name: /Refund order 1038.*didn’t work/ }))
    expect(await (await row()).findByRole('img', { name: 'Unread' })).toBeTruthy()
    await userEvent.click(await screen.findByRole('button', { name: /Refund order 1038.*didn’t work/ }))
    await waitFor(async () => expect((await row()).queryByRole('img', { name: 'Unread' })).toBeNull())
    await userEvent.click(await (await detail('“Refund order 1038” didn’t work')).findByRole('button', { name: 'Mark as unread' }))
    expect(await (await row()).findByRole('img', { name: 'Unread' })).toBeTruthy()
    press('u')
    await waitFor(() => expect(asked('markRead')).toEqual([['issue', true], ['issue', false], ['issue', true]]))
    expect(asked('decide')).toEqual([])
  })

  it('leaves read and unread out when the server doesn’t keep it', async () => {
    open('/inbox/issue')
    for (const i of server.items) delete i.read
    serverChanged()
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Mark as (un)?read$/ })).toBeNull())
    expect(screen.queryByRole('img', { name: 'Unread' })).toBeNull()
  })

  it('keeps the note when the fix couldn’t be sent', async () => {
    open('/inbox/issue')
    const it = await detail(/didn’t work/)
    await userEvent.click(it.getByRole('button', { name: 'Send a fix and resume' }))
    await userEvent.type(it.getByLabelText(/What should the agent do differently/), 'Use the till in the back')
    const real = server.ask.getMockImplementation()!
    server.ask.mockImplementation(async (name, ...args) => name === 'decide' ? { ok: false, reason: 'conflict', error: 'Every agent is stopped.' } : real(name, ...args))
    await userEvent.click(it.getByRole('button', { name: 'Send and resume' }))
    expect(await screen.findByText('Every agent is stopped.')).toBeTruthy()
    expect((it.getByLabelText(/What should the agent do differently/) as HTMLTextAreaElement).value).toBe('Use the till in the back')
  })

  it('offers only what the server can do', async () => {
    open('/inbox/issue')
    // An older server, and a person who isn't an admin.
    server.items.find(i => i.id === 'issue')!.actions = ['run_again', 'resolve']
    serverChanged()
    const it = await detail(/didn’t work/)
    expect(await it.findByRole('button', { name: 'Restart the run' })).toBeTruthy()
    await userEvent.click(it.getByRole('button', { name: 'More choices' }))
    expect(it.getAllByRole('menuitem').map(m => m.getAttribute('aria-label'))).toEqual(['Restart the run', 'Do nothing'])
  })

  it('links to the run, job, playbook and sub-system, but runs and jobs only for people who may see them', async () => {
    open('/inbox/approve')
    const links = async () => (await detail(/late birthday cake/)).getAllByRole('link').map(l => l.getAttribute('href'))
    await waitFor(async () => expect(await links()).toEqual([
      '/agent/demo/care-agent', '/operations/runs/run-reply', '/operations/jobs/orders/answer', expect.stringContaining('/system/demo?open='), '/system/demo', '/system/demo/sub/customer-care',
    ]))
    cleanup(); forgetServer()
    open('/inbox/approve', 'user')
    await waitFor(async () => expect(await links()).toEqual(['/agent/demo/care-agent', '/system/demo', '/system/demo/sub/customer-care']))
    expect(asked('run')).toEqual([])
    expect(asked('jobs')).toEqual([])
  })

  it('has the drafts to review when there’s no server, and says what’s missing', async () => {
    api.git.listPRs.mockResolvedValue({ ok: true, prs: [{
      number: 4, title: 'Open at 8', body: '', draft: false, author: { login: 'larkspur-riley', name: 'Riley Ash' }, headRefName: 'draft/open', reviewState: 'in_review', requestedReviewers: [PEOPLE.morgan.login],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), files: ['readmes/guide.md'], changedFiles: 1, reviewDetails: [], url: '',
    }] })
    open('/inbox', 'manager', false)
    await waitFor(async () => expect(await titles()).toEqual(['Open at 8']))
    expect((await list()).getByText(/Only drafts for now/)).toBeTruthy()
    const it = await detail('Open at 8')
    await userEvent.click(await screen.findByRole('button', { name: /guide/i }))
    expect(await screen.findByText('Open at 8.')).toBeTruthy()
    await userEvent.click(it.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(api.git.reviewPR).toHaveBeenCalledWith(ROOT, 4, 'approve', ''))
  })

  it('reviews a draft from the server on GitHub first, then tells the server', async () => {
    api.git.listPRs.mockResolvedValue({ ok: true, prs: [{
      number: 4, title: 'Open at 8', body: '', draft: false, author: { login: 'larkspur-riley', name: 'Riley Ash' }, headRefName: 'draft/open', reviewState: 'in_review', requestedReviewers: [],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), files: ['readmes/guide.md'], changedFiles: 1, reviewDetails: [], url: '',
    }] })
    open('/inbox/draft')
    server.add('draft', 'Open at 8', { type: 'review_draft', repo: 'larkspur/orders', number: 4, url: '', author: 'larkspur-riley', files: ['readmes/guide.md'], approvals: [] }, { from: { kind: 'person', id: 'larkspur-riley', name: 'Riley Ash' }, actions: ['approve', 'send_back'] })
    window.dispatchEvent(new Event('online'))
    api.git.reviewPR.mockResolvedValueOnce({ ok: false, error: 'GitHub is down.' })
    const it = await detail('Open at 8')
    const approve = await it.findByRole('button', { name: 'Approve' })
    await userEvent.click(approve)
    expect(await screen.findByText(/GitHub is down/)).toBeTruthy()
    expect(asked('decide')).toEqual([])
    await userEvent.click(approve)
    await waitFor(() => expect(asked('decide')).toEqual([['draft', { action: 'approve' }]]))
  })

  it('links a draft to GitHub for managers and admins only', async () => {
    const url = 'https://github.com/larkspur/orders/pull/4'
    const visit = async (role: Role) => {
      open('/inbox/draft', role)
      server.add('draft', 'Open at 8', { type: 'review_draft', repo: 'larkspur/orders', number: 4, url, author: 'larkspur-riley', files: ['readmes/guide.md'], approvals: [] }, { from: { kind: 'person', id: 'larkspur-riley', name: 'Riley Ash' }, actions: [] })
      window.dispatchEvent(new Event('online'))
      return detail('Open at 8')
    }
    expect((await (await visit('manager')).findByRole('link', { name: /View on GitHub/ })).getAttribute('href')).toBe(url)
    cleanup(); forgetServer()
    expect((await visit('user')).queryByRole('link', { name: /View on GitHub/ })).toBeNull()
  })

  it('shows the approver what was checked, and won’t publish what isn’t ready', async () => {
    api.git.listPRs.mockResolvedValue({ ok: true, prs: [{
      number: 5, title: 'Count at night', body: '', draft: false, author: { login: 'larkspur-riley', name: 'Riley Ash' }, headRefName: 'draft/count', reviewState: 'in_review', requestedReviewers: [],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), files: ['jobs/count.yaml'], changedFiles: 1, reviewDetails: [], url: '',
    }] })
    api.system.reviewCheck.mockResolvedValue({ ok: true, check: { files: [], found: [], checks: [{ about: 'New agents and jobs have an owner', blocks: true, problems: [{ file: 'jobs/count.yaml', message: 'It needs an owner.' }] }] } })
    open('/inbox/count')
    server.add('count', 'Count at night', { type: 'review_draft', repo: 'larkspur/orders', number: 5, url: '', author: 'larkspur-riley', files: ['jobs/count.yaml'], approvals: [] }, { from: { kind: 'person', id: 'larkspur-riley', name: 'Riley Ash' }, actions: ['approve', 'send_back', 'publish'] })
    server.does.reviewRead = () => ({ id: 'read', working: false, summary: '', error: null, notes: [{ about: 'risk', path: 'jobs/count.yaml', message: 'It now runs every night.' }] })
    window.dispatchEvent(new Event('online'))
    const checks = await detail('Checks')
    expect(await checks.findByText(/It needs an owner/)).toBeTruthy()
    expect(await checks.findByText(/It now runs every night/)).toBeTruthy()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Approve and publish' }).disabled).toBe(true)
  })
})

describe('home and agents', () => {
  it('lists what needs this person, and opens it', async () => {
    open('/')
    await userEvent.click(await screen.findByRole('button', { name: /^Answer: Which flour/ }))
    expect(where()).toBe('/inbox/question')
  })

  it('lets an admin pause an agent, and shows its runs', async () => {
    open('/agent/demo/care-agent')
    expect(await (await detail('Right now')).findByText('Answer the question about order 1042')).toBeTruthy()
    await userEvent.click(await screen.findByRole('button', { name: 'Pause' }))
    expect(asked('pauseAgent')).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Pause it' }))
    expect(await screen.findByRole('button', { name: 'Let it work again' })).toBeTruthy()
    expect(asked('pauseAgent')).toEqual([['orders', 'care-agent', true]])
    cleanup(); forgetServer()
    open('/agent/demo/care-agent', 'manager')
    await detail('Run log')
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull()
  })

  it('shows how each playbook’s last runs went, only to people who see runs', async () => {
    open('/agent/demo/care-agent', 'manager')
    const table = within(await screen.findByRole('table', { name: 'Playbooks it runs' }))
    expect((await table.findByRole('link', { name: /^Waiting on a person/ })).getAttribute('href')).toBe('/operations/runs/run-reply')
    expect(table.getByRole('img', { name: 'Its only run: 1 waiting on a person' })).toBeTruthy()
    expect(table.getByRole('row', { name: /Refund/ }).textContent).toContain('Not yet')
    cleanup(); forgetServer()
    open('/agent/demo/care-agent', 'user')
    await screen.findByRole('table', { name: 'Playbooks it runs' })
    expect(asked('playbookRuns')).toEqual([])
    expect(screen.queryByRole('columnheader', { name: 'Last run' })).toBeNull()
  })

  it('leaves the runs out when the server doesn’t know them yet', async () => {
    open('/agent/demo/care-agent')
    delete server.does.playbookRuns
    await waitFor(() => expect(asked('playbookRuns')).toHaveLength(1))
    expect(screen.queryByRole('columnheader', { name: 'Last run' })).toBeNull()
  })

  it('says what a playbook does and who someone is when you point at the name', async () => {
    open('/agent/demo/care-agent')
    const table = within(await screen.findByRole('table', { name: 'Playbooks it runs' }))
    const name = table.getByRole('link', { name: /^Reply/ })
    await userEvent.hover(name)
    const card = await screen.findByRole('tooltip')
    expect(card.textContent).toContain('Answers what a customer asked')
    expect(card.textContent).toContain('run by Care agent')
    expect(name.getAttribute('aria-describedby')).toBe(card.id)
    // Reading the card isn't opening the playbook.
    await userEvent.click(card)
    expect(where()).toBe('/agent/demo/care-agent')
    await userEvent.unhover(card)
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    await userEvent.hover(screen.getAllByRole('link', { name: 'Morgan Vale' })[0])
    expect((await screen.findByRole('tooltip')).textContent).toContain('Admin')
  })
})

describe('operations', () => {
  // Midday, so what ran an hour ago was always today.
  beforeEach(() => { vi.setSystemTime(new Date().setHours(12, 0, 0, 0)) })
  afterEach(() => { vi.useRealTimers() })

  it('lists runs, filters them, and opens one', async () => {
    open('/operations')
    // What isn't over is at the top, not in the list of finished runs.
    expect(await rows('Today runs')).toHaveLength(3)
    expect((await rows('Today runs'))[1]).toContain('Prompt step')
    await userEvent.click(screen.getByRole('button', { name: /^Status/ }))
    await userEvent.click(await screen.findByRole('option', { name: 'Failed' }))
    await waitFor(async () => expect(await rows('Today runs')).toEqual([expect.stringContaining('Refund order 1038')]))
    expect(screen.queryByRole('region', { name: 'Needs you' })).toBeNull()
    await userEvent.click(screen.getByText('Refund order 1038'))
    expect(where()).toBe('/operations/runs/run-refund')
    expect((await screen.findByRole('note')).textContent).toBe('The shop’s till didn’t answer.')
  })

  it('starts with what needs this person, then what’s in progress', async () => {
    open('/operations')
    server.items.splice(server.items.findIndex(i => i.id === 'question'), 1)
    serverChanged()
    const needs = await detail('Needs you')
    expect(await needs.findByRole('link', { name: 'Answer the question about order 1042' })).toBeTruthy()
    const going = await detail('In progress')
    expect(going.getByText('Plan next week’s bakes')).toBeTruthy()
    expect(going.getByText('Step 2 of 5: Count the standing orders')).toBeTruthy()
    // It needs a person, so it isn't in both.
    expect(going.queryByText('Answer the question about order 1042')).toBeNull()

    await userEvent.click(await needs.findByRole('button', { name: 'Look at it' }))
    expect(where()).toBe('/inbox/approve')
  })

  it('fixes a failed run from its own page', async () => {
    open('/operations')
    await userEvent.click(await (await detail('Needs you')).findByRole('button', { name: 'Send a fix' }))
    expect(where()).toBe('/operations/runs/run-refund?fix=1')
    const needs = await detail('It needs you')
    // The box is open already, and the error isn't said twice.
    await userEvent.type(needs.getByLabelText(/What should the agent do differently/), 'Use the till in the back')
    expect(screen.queryByRole('region', { name: 'What came out of it' })).toBeNull()
    await userEvent.click(needs.getByRole('button', { name: 'Send and resume' }))
    expect(asked('decide')).toEqual([['issue', { action: 'fix', text: 'Use the till in the back' }]])
    // It's the same run, going again.
    expect(await screen.findByText('Running', { selector: '.stat b' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'It needs you' })).toBeNull()
  })

  it('marks a failed run as complete, and says who did', async () => {
    open('/operations/runs/run-refund', 'manager')
    const needs = await detail('It needs you')
    await userEvent.click(await needs.findByRole('button', { name: 'More choices' }))
    await userEvent.click(needs.getByRole('menuitem', { name: 'Mark the run as complete' }))
    expect(asked('decide')).toEqual([['issue', { action: 'complete' }]])
    expect(await screen.findByText('Marked complete by Morgan Vale')).toBeTruthy()
    // What went wrong is still there to read.
    expect((await (await detail('What came out of it')).findByRole('note')).textContent).toBe('The shop’s till didn’t answer.')
  })

  it('groups runs by day, system or job', async () => {
    open('/operations')
    const day = 86_400_000
    const at = new Date(Date.now() - day).toISOString()
    server.runs.push({ ...server.runs.find(r => r.id === 'run-count')!, id: 'run-before', createdAt: at, startedAt: at, endedAt: at })
    serverChanged()
    const groups = () => screen.getAllByRole('table').map(t => t.getAttribute('aria-label'))
    await waitFor(() => expect(groups()).toEqual(['Today runs', 'Yesterday runs']))
    await userEvent.click(screen.getByRole('button', { name: 'System' }))
    expect(groups()).toEqual(['Orders › Order desk runs', 'Orders › Customer care runs'])
    await userEvent.click(screen.getByRole('button', { name: 'Job' }))
    await waitFor(() => expect(groups()).toEqual(['Daily count runs', 'Not part of a job runs', 'Answer customers runs']))
    expect(await rows('Daily count runs')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'Answer customers' }).getAttribute('href')).toBe('/operations/jobs/orders/answer')
  })

  it('links runs and jobs to their system, sub-system, agent and playbooks', async () => {
    open('/operations')
    const row = async (name: RegExp) => within(await screen.findByRole('row', { name }))
    const link = async (row: ReturnType<typeof within>, name: string) => (await row.findByRole('link', { name })).getAttribute('href')
    const run = await row(/Daily count/)
    expect(await link(run, 'Orders')).toBe('/system/demo')
    expect(await link(run, 'Order desk')).toBe('/system/demo/sub/order-desk')
    // It goes to the sub-system's page, not the run's.
    await userEvent.click(run.getByRole('link', { name: 'Order desk' }))
    expect(where()).toBe('/system/demo/sub/order-desk')
    cleanup(); forgetServer()

    open('/operations/runs/run-reply')
    const details = await detail('Where it belongs')
    expect(await link(details, 'Orders')).toBe('/system/demo')
    expect(await link(details, 'Customer care')).toBe('/system/demo/sub/customer-care')
    expect(await link(details, 'Answer customers')).toBe('/operations/jobs/orders/answer')
    expect(await link(details, 'Reply to a customer')).toContain('/system/demo?open=')
    cleanup(); forgetServer()

    open('/operations/jobs')
    const job = await row(/Answer customers/)
    expect(await link(job, 'Answer customers')).toBe('/operations/jobs/orders/answer')
    const group = within(await screen.findByRole('region', { name: 'Customer care' }))
    expect(await link(group, 'Open Customer care')).toBe('/system/demo/sub/customer-care')
    cleanup(); forgetServer()

    open('/operations/jobs/orders/answer')
    const about = await detail('Where it belongs')
    expect(await link(about, 'Orders')).toBe('/system/demo')
    expect(await link(about, 'Customer care')).toBe('/system/demo/sub/customer-care')
    expect(await link(about, 'Care agent')).toBe('/agent/demo/care-agent')
    expect((await (await detail('Playbooks it runs')).findByRole('link')).getAttribute('href')).toContain('/system/demo?open=')
  })

  it('shows a run’s steps, actions, cost and the Claude Console link to admins', async () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null)
    open('/operations/runs/run-reply')
    const steps = await detail('Step by step')
    expect(await steps.findByText('Asked for approval')).toBeTruthy()
    expect(steps.getByText('A tool didn’t work')).toBeTruthy()
    const actions = await detail('What it changed outside Atlas')
    expect(actions.getByText(/Sent a reply to order 1042/)).toBeTruthy()
    expect(actions.queryByText('Read order 1042')).toBeNull()
    expect(screen.getByText('$0.42', { selector: '.stat b' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Open in Claude Console' }))
    expect(opened).toHaveBeenCalledWith('https://platform.claude.com/sessions/run-reply')
    await userEvent.click(screen.getByRole('button', { name: 'Stop this run' }))
    await userEvent.click(screen.getByRole('button', { name: 'Stop it' }))
    expect(await screen.findByText('Cancelled', { selector: '.stat b' })).toBeTruthy()
  })

  it('says who has each inbox item of a run, and who decided', async () => {
    open('/operations/runs/run-reply', 'manager')
    const inbox = await detail('In the inbox')
    expect((await inbox.findAllByText(/^Approve action, assigned to /)).length).toBe(2)
    expect(inbox.getByText('Waiting')).toBeTruthy()
    expect(inbox.getByText(new RegExp(`^${PEOPLE.riley.name} approved this, .*[AP]M$`))).toBeTruthy()
  })

  it('keeps cost, stopping and the Console from managers, and everything from users', async () => {
    open('/operations/runs/run-reply', 'manager')
    await detail('Step by step')
    expect(screen.queryByText(/^Cost|budget$|^Model$/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Console|Stop/ })).toBeNull()
    cleanup(); forgetServer()
    open('/operations/cost', 'manager')
    expect(await screen.findByRole('table', { name: 'Today runs' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Cost and usage' })).toBeNull()
    expect(asked('costs')).toEqual([])
    cleanup(); forgetServer()
    open('/operations', 'user')
    await waitFor(() => expect(where()).toBe('/work'))
    expect(asked('runs')).toEqual([])
  })

  it('shows each role its own tabs, and only an admin what waits on someone', async () => {
    const tabs = async (of: string) => within(await screen.findByRole('navigation', { name: of })).getAllByRole('link').map(l => l.textContent)
    for (const [role, more] of [['admin', ['Runs', 'Jobs', 'Action log', 'Cost and usage']], ['manager', ['Runs', 'Jobs', 'Action log']], ['user', []]] as const) {
      open('/work', role)
      expect(await tabs('Work')).toEqual(['Drafts', 'Projects', ...more])
      cleanup(); forgetServer()
      open(`/people/${PEOPLE.morgan.login}`, role)
      expect(await tabs('People & agents')).toEqual(['People', 'Agents'])
      if (role === 'admin') {
        const waiting = await detail('Waiting on Morgan')
        expect((await waiting.findByRole('link', { name: /Which flour should the count use/ })).getAttribute('href')).toBe('/operations/runs/run-week')
      } else {
        await detail('Approves')
        expect(screen.queryByRole('region', { name: /^Waiting on/ })).toBeNull()
        expect(asked('systemInbox')).toEqual([])
      }
      cleanup(); forgetServer()
    }
  })

  it('lists the agents with what they’re doing, and leaves that out for users', async () => {
    open('/agents', 'manager')
    await waitFor(async () => expect((await rows('Agents')).find(r => r?.startsWith('Desk agent'))).toMatch(/Running.*Started/))
    cleanup(); forgetServer()
    open('/agents', 'user')
    const table = within(await screen.findByRole('table', { name: 'Agents' }))
    expect(table.getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Agent', 'Where', 'Looked after by'])
    expect(table.getByRole('link', { name: 'Desk agent' })).toBeTruthy()
    expect(asked('agents')).toEqual([])
  })

  it('never shows a cost nobody reported as zero', async () => {
    open('/operations/runs/run-label')
    // The cost, the model and the tokens.
    expect(await screen.findAllByText('Not reported')).toHaveLength(3)
    expect(screen.queryByText('$0')).toBeNull()
  })

  it('groups jobs by their sub-system, their next run or their agent', async () => {
    open('/operations/jobs')
    server.jobs[1].nextAt = new Date().toISOString()
    serverChanged()
    const groups = () => screen.getAllByRole('table').map(t => t.getAttribute('aria-label'))
    // Nobody has the playbook that one of them runs, so its sub-system isn't known.
    await waitFor(() => expect(groups()).toEqual(['Customer care jobs', 'Order desk jobs', 'Not in one sub-system jobs']))
    expect((await rows('Order desk jobs'))[0]).toContain('Weekdays, 7:00 AM')
    expect((await rows('Not in one sub-system jobs'))[0]).toContain('Can’t run: There’s no playbook')
    await userEvent.click(screen.getByRole('button', { name: 'Next run' }))
    expect(groups()).toEqual(['Today jobs', 'No planned time jobs'])
    await userEvent.click(screen.getByRole('button', { name: 'Agent' }))
    expect(groups()).toEqual(['Care agent jobs', 'Desk agent jobs'])
    expect(await rows('Desk agent jobs')).toHaveLength(2)
  })

  it('opens a job, with its set-up and its runs', async () => {
    open('/operations/jobs')
    await userEvent.click(await screen.findByText('Drafts a reply to each question.'))
    expect(where()).toBe('/operations/jobs/orders/answer')
    expect((await detail('Set up')).getByText('$5 a run, then it stops')).toBeTruthy()
    expect((await detail('Set up')).getByText('Tries 1 more time')).toBeTruthy()
    expect(screen.getByText('Waiting on a person', { selector: '.stat b' })).toBeTruthy()
    expect(await rows('Runs')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'See all runs' }).getAttribute('href')).toBe('/operations?system=orders&job=answer')
    cleanup(); forgetServer()
    open('/operations/jobs/orders/gone')
    expect(await screen.findByRole('region', { name: 'This job isn’t here' })).toBeTruthy()
  })

  it('pauses and starts jobs for admins only', async () => {
    open('/operations/jobs')
    await userEvent.click(await screen.findByRole('switch', { name: 'Daily count is on' }))
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Daily count is on' }).getAttribute('aria-checked')).toBe('false'))
    expect(where()).toBe('/operations/jobs')
    cleanup(); forgetServer()
    open('/operations/jobs/orders/tidy')
    expect((await screen.findByRole('button', { name: 'Run now' }) as HTMLButtonElement).disabled).toBe(true)
    cleanup(); forgetServer()
    open('/operations/jobs/orders/answer')
    await userEvent.click(await screen.findByRole('button', { name: 'Run now' }))
    expect(asked('runJob')).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Run it now' }))
    await waitFor(() => expect(where()).toBe('/operations/runs/run-answer-now'))
    cleanup(); forgetServer()
    open('/operations/jobs/orders/answer', 'manager')
    await detail('Set up')
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Run now' })).toBeNull()
    expect(screen.queryByText('Budget')).toBeNull()
    cleanup(); forgetServer()
    open('/operations/jobs/orders/answer', 'user')
    await waitFor(() => expect(where()).toBe('/'))
    expect(asked('jobs')).toEqual([])
  })

  it('makes a new job as a draft', async () => {
    open('/operations/jobs', 'manager')
    await userEvent.click(await screen.findByRole('button', { name: '+ New job' }))
    await userEvent.type(screen.getByLabelText('Name'), 'Morning replies')
    await userEvent.type(screen.getByLabelText('What it does'), 'Answers the night’s questions.')
    await userEvent.type(screen.getByLabelText('Minutes a run saves'), '45')
    await userEvent.type(screen.getByLabelText('Cost of that person an hour'), '30')
    const choose = async (what: RegExp, option: string) => { await userEvent.click(screen.getByRole('button', { name: what })); await userEvent.click(await screen.findByRole('option', { name: option })) }
    await choose(/^Agent: /, 'Care agent')
    await userEvent.click(screen.getByRole('checkbox', { name: /Reply/ }))
    await choose(/^When it starts/, 'Weekdays')
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }))
    await waitFor(() => expect(where()).toBe('/system/demo'))
    const file = world.branches['draft/add-morning-replies']['jobs/morning-replies.yaml']
    expect(yaml.load(file)).toEqual({
      name: 'Morning replies', description: 'Answers the night’s questions.', human_minutes_saved: 45, human_hourly_cost_usd: 30, agent: 'care-agent', playbooks: ['customer-care__reply-playbook'], owner: PEOPLE.morgan.login, retries: 1,
      trigger: { schedule: '0 9 * * 1-5', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    })
    expect(world.branches.main['jobs/morning-replies.yaml']).toBeUndefined()
  })

  it('asks for an approved project when the company wants one', async () => {
    api.company.team.mockResolvedValue({ ...TEAM, jobsNeedProject: true })
    const project = { open: '', owner: null, state: null, approved: true, changedAt: null }
    api.system.work.mockResolvedValue({ ok: true, published: [], drafts: [], projects: [{ ...project, path: 'work/projects/ovens', name: 'Ovens' }, { ...project, path: 'work/projects/idea', name: 'Idea', approved: false }] })
    open('/operations/jobs', 'manager')
    await userEvent.click(await screen.findByRole('button', { name: '+ New job' }))
    await userEvent.type(screen.getByLabelText('Name'), 'Night count')
    await userEvent.click(screen.getByRole('checkbox', { name: /Reply/ }))
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Create draft' }).disabled).toBe(true)
    await userEvent.click(await screen.findByRole('button', { name: /^Project/ }))
    expect(screen.queryByRole('option', { name: 'Idea' })).toBeNull()
    await userEvent.click(await screen.findByRole('option', { name: 'Ovens' }))
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }))
    // Without an agent, Atlas runs the playbook itself.
    await waitFor(() => expect(yaml.load(world.branches['draft/add-night-count']['jobs/night-count.yaml'])).toEqual({
      name: 'Night count', playbooks: ['customer-care__reply-playbook'], owner: PEOPLE.morgan.login, project: 'work/projects/ovens', retries: 1, trigger: { manual: true },
    }))
  })

  it('logs every action with who approved it', async () => {
    open('/operations/log')
    const log = await rows('Actions')
    expect(log).toHaveLength(4)
    expect(log[0]).toMatch(/Sent a reply.*Riley Ash.*1 person.*Done/)
    expect(log[2]).toMatch(/Refunds over \$200 need an admin.*None.*Stopped by limit/)
    expect(log[3]).toContain('Sent something with Desk mail')
  })

  it('shows what work costs, by playbook or model', async () => {
    open('/operations/cost')
    expect(await screen.findByText('$86.40')).toBeTruthy()
    expect(await screen.findByText('$0.60')).toBeTruthy() // 145 of 157 runs said what they cost
    await userEvent.click(screen.getByRole('button', { name: 'Model' }))
    expect(await screen.findByText('Claude Opus 5.6')).toBeTruthy()
    expect((await detail('Started by')).getByText('Helpdesk')).toBeTruthy()
  })

  it('shows the time jobs saved, and which ones don’t say yet', async () => {
    open('/operations/cost')
    const table = within(await screen.findByRole('table', { name: 'Time saved by jobs' }))
    const [, answer, count] = table.getAllByRole('row').map(r => r.textContent)
    expect(answer).toMatch(/Answer customers.*118.*15 min.*29\.5.*\$1,180.*at \$40 an hour.*\$52\.10/)
    expect(count).toMatch(/Daily count.*30.*Not set/)
    expect(screen.getByText(/30 runs can’t be counted/)).toBeTruthy()
  })

  it('shows costs from a server that doesn’t know about time saved yet', async () => {
    open('/operations')
    server.does.savings = () => { throw new Error('There’s nothing here.') }
    await userEvent.click(await screen.findByRole('link', { name: 'Cost and usage' }))
    expect(await screen.findByText('$86.40')).toBeTruthy()
    await waitFor(() => expect(asked('savings')).toHaveLength(1))
    expect(screen.queryByText('Time saved by jobs')).toBeNull()
  })

  it('keeps what loaded when the server goes away, and says so', async () => {
    open('/operations')
    await rows('Today runs')
    server.fail('offline')
    window.dispatchEvent(new Event('online'))
    expect((await screen.findByText(/can’t reach your company’s server/)).textContent).toContain('may be out of date')
    expect(await rows('Today runs')).toHaveLength(3)
  })
})

it('writes a file that a spreadsheet can’t mistake for a formula', () => {
  expect(toCsv([['a "b"', '=HYPERLINK("x")', '-5', '-x']])).toBe('\uFEFF"a ""b""","\'=HYPERLINK(""x"")",-5,\'-x\r\n')
})

describe('the scorecard', () => {
  it('shows the north star, every other number, and each finished week', async () => {
    open('/scorecard')
    const star = await detail('Baking classes sold')
    expect(star.getByText('$3,200', { selector: 'strong' })).toBeTruthy()
    expect(star.getByText('Up from $2,600 the week before')).toBeTruthy()
    expect(star.getByText('Off target')).toBeTruthy()
    expect(star.getByText(/of \$52,000, or 19%/).textContent).toContain('should be by now: $16,000')
    expect(screen.getByText('Week of Jan 26 to Feb 1 · 31% of the way through Q1 2026')).toBeTruthy()
    const [first, , refunds, , ai] = await rows('Week by week')
    expect(first).toBe('Baking classes sold$2,100$1,800$2,600$3,200$9,700')
    // Nothing to refund is $0. A number that isn't known is a dash.
    expect(refunds).toBe('Refunds$0$150$0$75$225')
    expect(ai).toBe('AI cost$40$38––$78')
  })

  it('opens a number to say how it’s counted, and what went wrong with it', async () => {
    open('/scorecard')
    expect(await screen.findByText('Couldn’t be updated')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'AI cost, –' }))
    const about = await detail('About AI cost')
    expect(about.getByText('$520 or less for Q1 2026')).toBeTruthy()
    expect(about.getByText(/last reading didn’t work: The till didn’t answer/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Refunds, $75' }))
    expect((await detail('About Refunds')).getByText('None yet. Atlas only tracks it.')).toBeTruthy()
  })

  it('compares the newest week with a weekly goal, not the total', async () => {
    const weekly = { goal: null, pace: null, weeklyGoal: 3000, state: 'on-target' as const }
    open('/scorecard')
    const students = within(await screen.findByRole('button', { name: 'New students, 14' }))
    expect(students.getByText('On target')).toBeTruthy()
    expect(students.getByText(/1 of 4 weeks reached the goal/).textContent).toBe('41, and 1 of 4 weeks reached the goal')
    const card = server.does.scorecard!({})
    server.does.scorecard = () => ({ ...card, metrics: card.metrics.map(m => m.northStar ? { ...m, ...weekly } : m) })
    serverChanged()
    const star = await detail('Baking classes sold')
    expect(await star.findByText('Goal: $3,000 a week', { selector: 'b' })).toBeTruthy()
    expect(star.getByRole('img', { name: '107% of the goal' })).toBeTruthy()
  })

  it('checks the numbers again, and shows them once the server is done', async () => {
    open('/scorecard')
    const answer = server.does.scorecard!
    let checking = false
    server.does.scorecard = q => ({ ...answer(q), checking })
    server.does.checkScorecard = () => { checking = true; return { ...answer({}), checking } }
    await userEvent.click(await screen.findByRole('button', { name: 'Check again' }))
    expect((await screen.findByRole('button', { name: 'Checking…' })).hasAttribute('disabled')).toBe(true)
    checking = false
    expect(await screen.findByRole('button', { name: 'Check again' }, { timeout: 5000 })).toBeTruthy()
    expect(asked('checkScorecard')).toHaveLength(1)
  })

  it('is on Home for an admin, and nobody else is shown or sent it', async () => {
    open('/')
    const card = await detail('Scorecard')
    expect(card.getByText('$3,200')).toBeTruthy()
    expect(card.getByRole('link', { name: 'Open scorecard' }).getAttribute('href')).toBe('/scorecard')
    cleanup(); forgetServer()
    open('/', 'manager')
    await screen.findByRole('region', { name: /Needs you/ })
    expect(screen.queryByRole('region', { name: 'Scorecard' })).toBeNull()
    expect(asked('scorecard')).toEqual([])
    cleanup()
    open('/scorecard', 'manager')
    expect(await screen.findByText('Only for admins')).toBeTruthy()
    expect(asked('scorecard')).toEqual([])
  })

  it('leaves Home once the company has no scorecard', async () => {
    open('/')
    await detail('Scorecard')
    server.does.scorecard = () => { throw new Error('Your company hasn’t set up a scorecard.') }
    serverChanged()
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Scorecard' })).toBeNull())
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { ToastProvider } from '../../components/Toast'
import { CompanyContext } from '../../hooks/useCompany'
import { longDate, shortDate } from '../../planning/planItems'
import BreakthroughPage from '../BreakthroughPage'
import Planning from '../Planning'
import ProjectPage from '../ProjectPage'
import { inDays, planningWorld } from './planningWorld'

let api: ReturnType<typeof planningWorld>['api']
let world: ReturnType<typeof planningWorld>['world']
beforeEach(() => {
  ({ api, world } = planningWorld())
  ;(window as unknown as { api: unknown }).api = api
})
afterEach(cleanup)

const Where = () => { const { pathname, search } = useLocation(); return <output aria-label="Address">{pathname + search}</output> }
const where = () => screen.getByLabelText('Address').textContent
const region = async (name: string | RegExp) => within(await screen.findByRole('region', { name }))
const OVENS = '/planning/project/demo/work/projects/earlier-ovens'
const NOON = '/planning/breakthrough/demo/work/breakthroughs/sell-out-by-noon/breakthrough.md'

function open(path: string, role: 'user' | 'manager' | 'admin' = 'manager', login = 'casey', name = 'Casey Lin') {
  api.auth.identity.mockResolvedValue({ identity: { login, name, avatarUrl: '' } })
  const membership = { repo: '', company: 'Larkspur Bakery', person: { login, name, role }, systems: [], closed: [] }
  render(
    <CompanyContext value={{ membership, progress: null, updating: false, updatedAt: null, sync: vi.fn() }}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/planning" element={<Planning />} />
            <Route path="/planning/project/:systemId/*" element={<ProjectPage />} />
            <Route path="/planning/breakthrough/:systemId/*" element={<BreakthroughPage />} />
            <Route path="*" element={null} />
          </Routes>
          <Where />
        </MemoryRouter>
      </ToastProvider>
    </CompanyContext>,
  )
  return userEvent.setup()
}
/** What the draft made from a page holds. */
const drafted = (branch: string, file: string) => world.branches[branch]?.[`work/projects/earlier-ovens/${file}`] ?? ''

describe('the Planning page', () => {
  it('shows breakthroughs with their number, and the projects in progress', async () => {
    open('/planning', 'admin', 'riley', 'Riley Stone')
    const breakthroughs = await region('Breakthroughs')
    expect(breakthroughs.getByRole('heading', { level: 2 }).textContent).toBe('Breakthroughs for Q1')
    const [noon, delivery] = breakthroughs.getAllByRole('listitem')
    expect(noon.textContent).toMatch(/72%of 80% by Mar 31.*\. Loaves sold before noon/)
    expect(delivery.textContent).toContain('Not started')
    const projects = await region('Projects')
    expect(projects.getAllByRole('link').map(l => l.textContent)).toEqual(['Start the ovens earlier', 'Count what sold yesterday'])
    expect(projects.getByText('No end date')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'New breakthrough' })).toBeTruthy()
  })
  it('narrows to one breakthrough’s projects, and back', async () => {
    const user = open('/planning')
    await user.click(await screen.findByRole('button', { name: 'Show only the projects for Would people pay for delivery?' }))
    expect(screen.getByText(/^Only showing/).textContent).toContain('Would people pay for delivery?')
    expect(screen.getByRole('link', { name: 'Try delivery by bike' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Count what sold yesterday' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Show all' }))
    expect(screen.getByRole('link', { name: 'Count what sold yesterday' })).toBeTruthy()
  })
  it('puts what needs a decision in the board’s first column', async () => {
    const user = open('/planning')
    await user.click(await screen.findByRole('button', { name: 'Board' }))
    expect((await region('Needs attention')).getAllByRole('link')).toHaveLength(1)
    expect((await region('Completed')).getByText('A new sign for the door')).toBeTruthy()
  })
  it('asks a manager to check their own update, and lets only admins add a breakthrough', async () => {
    open('/planning')
    expect(await screen.findByText('The update for Start the ovens earlier is ready')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'New breakthrough' })).toBeNull()
  })
  it('points an admin to the newest leadership brief', async () => {
    world.branches.main[`reference/briefs/${inDays(0)}.md`] = '# Brief'
    const user = open('/planning', 'admin', 'riley', 'Riley Stone')
    await user.click(await screen.findByRole('button', { name: 'Open the brief' }))
    expect(where()).toBe(`/system/demo?open=${encodeURIComponent(`reference/briefs/${inDays(0)}.md`)}`)
  })
  it('starts a project in a draft, with its breakthrough and owner', async () => {
    const user = open('/planning')
    await user.click(await screen.findByRole('button', { name: 'New project' }))
    await user.type(screen.getByPlaceholderText('What gets made or changed'), 'Sell rolls')
    await user.click(screen.getByRole('button', { name: 'Breakthrough: None' }))
    await user.click(screen.getByRole('option', { name: 'Sell out by noon' }))
    await user.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(where()).toMatch(/^\/planning\/project\/demo\/work\/projects\/.*sell-rolls\?tab=pitch$/))
    const [, files] = Object.entries(world.branches).find(([b]) => b.startsWith('draft/'))!
    const pitch = Object.entries(files).find(([f]) => /sell-rolls\/pitch\.md$/.test(f))![1]
    expect(pitch).toContain('owner: Casey Lin')
    expect(pitch).toContain('status: Proposed')
    expect(pitch).toContain('breakthrough: sell-out-by-noon')
    expect(await screen.findByRole('heading', { level: 1, name: 'Sell rolls' })).toBeTruthy()
  })
})

describe('a project', () => {
  const NAME = 'Monday rota'
  const BRANCH = 'draft/monday-rota'
  const start = async (user: ReturnType<typeof open>) => {
    await user.click(await screen.findByRole('button', { name: 'Start a draft' }))
    await user.type(screen.getByLabelText('What are you changing?'), NAME)
    await user.click(screen.getByRole('button', { name: 'Start' }))
    return region('Your draft')
  }
  const review = (branch: string, title: string) => api.git.listPRs.mockResolvedValue({ ok: true, prs: [{
    number: 7, title, body: '', draft: false, author: { login: 'casey', name: 'Casey Lin' }, headRefName: branch, reviewState: 'in_review', requestedReviewers: ['riley'], reviewers: ['riley'],
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), files: ['work/projects/earlier-ovens/updates.md'], changedFiles: 1, reviewDetails: [], approvedBy: [], changesRequestedBy: [], url: '',
  }] })

  it('can only be read until there’s a draft', async () => {
    open(OVENS)
    await screen.findByRole('button', { name: 'Start a draft' })
    expect(screen.queryByRole('button', { name: /^(Status|Stage|Owners|Ends):/ })).toBeNull()
    expect((await region('Links')).queryByRole('button')).toBeNull()
    expect(screen.queryByLabelText(/Ask Claude to change/)).toBeNull()
    expect(api.drafts.create).not.toHaveBeenCalled()
  })
  it('starts a draft that’s part of it, keeps every change there, and goes back to the Live Version', async () => {
    const user = open(OVENS)
    const bar = await start(user)
    expect(bar.getByText(/You’re in your draft “Monday rota”/)).toBeTruthy()
    expect(drafted(BRANCH, 'drafts/monday-rota.md')).toContain('title: Monday rota')
    await user.click(await screen.findByRole('button', { name: /^Stage:/ }))
    await user.click(screen.getByRole('option', { name: 'Team Rollout' }))
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await user.type(screen.getByLabelText('Web address'), 'http://not-safe.example.com')
    expect((screen.getByRole('button', { name: 'Add link' }) as HTMLButtonElement).disabled).toBe(true)
    await user.clear(screen.getByLabelText('Web address'))
    await user.type(screen.getByLabelText('Web address'), 'https://photos.example.com/ovens')
    await user.click(screen.getByRole('button', { name: 'Add link' }))
    await waitFor(() => expect(drafted(BRANCH, 'README.md')).toContain('[photos.example.com](https://photos.example.com/ovens)'))
    expect(drafted(BRANCH, 'README.md')).toContain('stage: Team Rollout')
    expect(drafted(BRANCH, 'README.md')).toContain('[Oven rota]')
    expect(api.drafts.create).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'See the Live Version' }))
    const properties = await region('Properties')
    expect(properties.getByText('AI-ify')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Start a draft' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Edit in draft' }))
    expect(await screen.findByRole('button', { name: 'Stage: Team Rollout' })).toBeTruthy()
  })
  it('asks which draft when there are several', async () => {
    for (const b of ['draft/one', 'draft/two']) { world.branches[b] = { ...world.branches.main, 'work/projects/earlier-ovens/notes.md': b }; world.folders.add(b) }
    const user = open(OVENS)
    await user.click(await screen.findByRole('button', { name: 'Edit in draft' }))
    const menu = within(screen.getByRole('group', { name: 'Your drafts' }))
    expect(menu.getAllByRole('button').map(b => b.textContent)).toEqual(['Two', 'One', 'Start another draft'])
    await user.click(menu.getByRole('button', { name: 'One' }))
    expect(where()).toContain(`draft=${encodeURIComponent('draft/one')}`)
  })
  it('opens the editor to send the draft for approval', async () => {
    const user = open(OVENS)
    const bar = await start(user)
    await user.click(bar.getByRole('button', { name: 'Send for approval' }))
    await waitFor(() => expect(where()).toBe(`/system/demo?open=${encodeURIComponent('work/projects/earlier-ovens/README.md')}&submit=1`))
  })

  it('can’t be extended without saying why, and sends that by itself, always the same way', async () => {
    const user = open(OVENS)
    await user.click(await screen.findByRole('button', { name: 'Ask for more time' }))
    const send = () => screen.getByRole('button', { name: 'Send update' }) as HTMLButtonElement
    expect(send().disabled).toBe(true)
    await user.type(screen.getByLabelText(/How much more, why/), '   ')
    expect(send().disabled).toBe(true)
    await user.type(screen.getByLabelText(/How much more, why/), 'Mondays need another person.')
    fireEvent.change(screen.getByLabelText(/New end date/), { target: { value: inDays(10) } })
    await user.click(send())
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Ask for more time' })).toBeNull())
    const [folder, title, body] = api.git.createPR.mock.calls[0]
    const files = world.branches[Object.keys(world.branches).find(b => b !== 'main')!]
    expect(folder).toMatch(/^\/demo\/drafts\/more-time/)
    expect(title).toBe(`More time: Start the ovens earlier, ${shortDate(inDays(0))}`)
    expect(body.split('\n\n').map(l => /^\*\*(.+?):\*\*/.exec(l)?.[1])).toEqual(['Project', 'Status', 'Decision', 'Why', 'From', 'What this changes'])
    expect(files['work/projects/earlier-ovens/updates.md']).toContain(`**Decision:** More time, to ${longDate(inDays(10))}. Asked for by Casey Lin.\n**Why:** Mondays need another person.`)
    expect(files['work/projects/earlier-ovens/updates.md']).toContain('Two people said yes')
    expect(files['work/projects/earlier-ovens/README.md']).toContain(inDays(10))
    expect(api.server.ask).not.toHaveBeenCalledWith('publishUpdate', expect.anything(), expect.anything())
    expect(world.branches.main['work/projects/earlier-ovens/README.md']).not.toContain(inDays(10))
  })
  const write = async (user: ReturnType<typeof open>) => {
    await user.click(await screen.findByRole('button', { name: 'Write an update' }))
    await user.type(screen.getByLabelText(/What changed since/), 'All three start at five.')
    await user.click(screen.getByRole('button', { name: 'Send update' }))
  }
  it('publishes an owner’s update right away when the company’s server says it can', async () => {
    api.server.ask.mockImplementation(async call => call === 'publishUpdate' ? { ok: true, value: { published: true, why: null } } : { ok: false, reason: 'not_connected', error: '' })
    await write(open(OVENS))
    expect(await screen.findByText('Your update is live.')).toBeTruthy()
    expect(api.server.ask).toHaveBeenCalledWith('publishUpdate', 'demo', 7)
    expect(Object.keys(world.branches)).toEqual(['main'])
  })
  it('waits for approval otherwise, and says so instead of asking for another', async () => {
    const user = open(OVENS)
    api.git.createPR.mockImplementationOnce(async (_folder, title) => {
      review('draft/update-ovens', title)
      return { ok: true, url: 'https://github.com/demo/system/pull/7' }
    })
    await write(user)
    expect(await screen.findByText(/It’s waiting for Riley Stone/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Write an update' })).toBeNull()
  })
  it('keeps what was written when it couldn’t be sent, and leaves no draft behind', async () => {
    api.git.publish.mockResolvedValueOnce({ ok: false, error: 'No connection.' } as never)
    await write(open(OVENS))
    expect(await screen.findByText('No connection.')).toBeTruthy()
    expect((screen.getByLabelText(/What changed since/) as HTMLTextAreaElement).value).toBe('All three start at five.')
    expect(Object.keys(world.branches)).toEqual(['main'])
  })
  it('never sends a key', async () => {
    api.system.submitCheck.mockResolvedValueOnce({ ok: true, check: { files: [], plan: null, checks: [], found: [{ level: 'key', file: 'a', line: 1, what: 'A key', starts: 'sk' }] } } as never)
    await write(open(OVENS))
    expect(await screen.findByText(/password or key/)).toBeTruthy()
    expect(api.git.publish).not.toHaveBeenCalled()
  })
  it('asks for the same reason when it’s finished from its status in a draft', async () => {
    const user = open(OVENS, 'admin', 'riley', 'Riley Stone')
    await start(user)
    await user.click(await screen.findByRole('button', { name: /^Status:/ }))
    await user.click(screen.getByRole('option', { name: 'Completed' }))
    await user.type(await screen.findByLabelText(/What changed, and who looks after it now/), 'All ovens start at five.')
    await user.click(screen.getByRole('button', { name: 'Save in this draft' }))
    await waitFor(() => expect(drafted(BRANCH, 'README.md')).toContain('status: Done'))
    expect(drafted(BRANCH, 'updates.md')).toContain('Finished. Decided by Riley Stone.')
    expect(api.git.createPR).not.toHaveBeenCalled()
  })
  it('lets an owner confirm an update', async () => {
    const user = open(OVENS)
    await user.click(await screen.findByRole('button', { name: 'Looks right' }))
    await waitFor(() => expect(api.git.createPR).toHaveBeenCalled())
    const files = world.branches[Object.keys(world.branches).find(b => b !== 'main')!]
    expect(files['work/projects/earlier-ovens/updates.md'].match(/Confirmed by/g)).toHaveLength(2)
  })
  it('links a draft that’s already going, in that draft', async () => {
    world.branches['draft/opening-steps'] = { ...world.branches.main, 'readmes/opening.md': '# Opening' }
    world.folders.add('draft/opening-steps')
    const user = open(OVENS)
    const drafts = await region('Drafts')
    expect(drafts.getByText('New rota for the first oven')).toBeTruthy()
    await user.click(drafts.getByRole('button', { name: 'Link a draft' }))
    await user.click(screen.getByRole('radio', { name: /Opening Steps/ }))
    await user.click(screen.getByRole('button', { name: 'Link it' }))
    expect(await drafts.findByRole('button', { name: 'Open Opening Steps' })).toBeTruthy()
    expect(drafted('draft/opening-steps', 'drafts/opening-steps.md')).toContain('draft: draft/opening-steps')
    expect(api.drafts.create).not.toHaveBeenCalled()
  })
  it('copies what Claude needs to pick it up', async () => {
    const user = open(OVENS)
    const copied = vi.spyOn(navigator.clipboard, 'writeText')
    await user.click(await screen.findByRole('button', { name: 'Copy for Claude' }))
    expect(await screen.findByText('Copied. Paste it into Claude.')).toBeTruthy()
    const [text] = copied.mock.calls[0]
    expect(text).toContain('- work/projects/earlier-ovens/plan.md')
    expect(text).toContain('Next in the plan: Write the new opening steps')
    expect(text).toContain('never publish it yourself')
  })
})

describe('a breakthrough', () => {
  it('shows its number, its document and its projects', async () => {
    open(NOON)
    expect(await screen.findByRole('heading', { level: 1, name: 'Sell out by noon' })).toBeTruthy()
    expect(await screen.findByText('Bread that’s left at closing is thrown away.')).toBeTruthy()
    expect((await region(/^Projects/)).getAllByRole('row')).toHaveLength(3)
  })
  it('changes its number in a draft', async () => {
    const user = open(NOON)
    await user.click(await screen.findByRole('button', { name: 'Start a draft' }))
    expect(screen.queryByRole('button', { name: 'Now: 72%' })).toBeNull()
    await user.type(screen.getByLabelText('What are you changing?'), 'New number{Enter}')
    await user.click(await screen.findByRole('button', { name: 'Now: 72%' }))
    await user.clear(screen.getByLabelText('Now'))
    await user.type(screen.getByLabelText('Now'), '75%{Enter}')
    expect(await screen.findByRole('button', { name: 'Now: 75%' })).toBeTruthy()
    expect(world.branches['draft/new-number']['work/breakthroughs/sell-out-by-noon/breakthrough.md']).toContain('now: 75%')
  })
})

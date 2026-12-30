import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { ToastProvider } from '../../components/Toast'
import { CompanyContext } from '../../hooks/useCompany'
import { rememberedDraft } from '../../utils/openVersion'
import BreakthroughPage from '../BreakthroughPage'
import MyWork from '../MyWork'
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
            <Route path="/my-work" element={<MyWork />} />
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
    expect(delivery.textContent).toMatch(/ProposedWould people pay for delivery\?No answer yetA question to answer/)
    const projects = await region('Projects')
    expect(projects.getAllByRole('link').map(l => l.textContent)).toEqual(['Count what sold yesterday', 'Start the ovens earlier'])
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
  it('puts breakthroughs in the order their files say', async () => {
    const file = 'work/breakthroughs/try-delivery/breakthrough.md'
    world.branches.main[file] = world.branches.main[file].replace('---\n', '---\norder: 1\n')
    open('/planning')
    expect((await region('Breakthroughs')).getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual(['Would people pay for delivery?', 'Sell out by noon'])
  })
  it('shows a board with a column for each ClickUp status, or by owner', async () => {
    const user = open('/planning')
    await user.click(await screen.findByRole('button', { name: 'Board' }))
    const columns = () => [...document.querySelectorAll('.board-column h2')].map(h => h.textContent)
    expect(columns()).toEqual(['To shape1', 'To do0', 'In progress2', 'Needs help0', 'Needs changes0', 'In review0', 'Complete1'])
    expect((await region('Complete')).getByText('A new sign for the door')).toBeTruthy()
    await user.click(within(screen.getByRole('group', { name: 'Group by' })).getByRole('button', { name: 'Owner' }))
    expect(columns()).toEqual(['Casey Lin1', 'Sam1'])
  })
  it('shows projects over time, and says which have no dates', async () => {
    const user = open('/planning')
    await user.click(await screen.findByRole('button', { name: 'Timeline' }))
    const timeline = await region('Timeline')
    expect(timeline.getByRole('img', { name: /^\w+ \d+.* to \w+ \d+/ })).toBeTruthy()
    expect(timeline.getByText('No dates yet')).toBeTruthy()
  })
  it('reads a breakthrough’s number from the metric it’s about, and says where it’s from', async () => {
    const file = 'work/breakthroughs/sell-out-by-noon/breakthrough.md'
    world.branches.main[file] = world.branches.main[file].replace('now: 72%', 'now: 72%\nmetric: demo/noon-share')
    const read = api.system.read.getMockImplementation()!
    api.system.read.mockImplementation(async folder => ({ ...await read(folder), metrics: { timeZone: 'UTC', kpis: [{ metric: 'noon-share', name: 'Sold by noon', unit: 'percent' as const, better: 'higher' as const, target: 90 }] } }))
    api.server.ask.mockImplementation(async call => call === 'metrics' ? { ok: true, value: { system: 'demo', lastRead: null, values: [{ metric: 'noon-share', value: 64, unit: 'percent', window: { from: inDays(-9), to: inDays(-3) }, measuredAt: new Date().toISOString(), source: 'The till' }] } } : { ok: false, reason: 'offline', error: '' })
    open('/planning')
    const card = within((await region('Breakthroughs')).getAllByRole('listitem')[0])
    expect(await card.findByText('64%')).toBeTruthy()
    expect(card.getByText(/^of 80%/)).toBeTruthy()
    expect(card.getByText(/^Live from Demo System/)).toBeTruthy()
  })
  it('reminds a manager of a project without a recent update, and lets only admins add a breakthrough', async () => {
    world.branches.main['work/projects/earlier-ovens/updates.md'] = `# Updates\n\n## ${inDays(-9)}\n\n**Status:** On track\n`
    open('/planning')
    expect(await screen.findByText('Start the ovens earlier needs an update')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'New breakthrough' })).toBeNull()
  })
  it('points an admin to this week’s published leadership brief', async () => {
    world.branches.main[`reference/briefs/${inDays(0)}.md`] = '# Brief'
    const user = open('/planning', 'admin', 'riley', 'Riley Stone')
    await user.click(await screen.findByRole('button', { name: 'See the current brief' }))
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
    expect(pitch).toContain('status: To shape')
    expect(pitch).toContain('breakthrough: sell-out-by-noon')
    expect(await screen.findByRole('heading', { level: 1, name: 'Sell rolls' })).toBeTruthy()
  })
})

describe('a project', () => {
  const EDITOR = `/system/demo?open=${encodeURIComponent('work/projects/earlier-ovens/README.md')}`
  const working = (...branches: string[]) => { for (const b of branches) { world.branches[b] = { ...world.branches.main, 'work/projects/earlier-ovens/notes.md': b }; world.folders.add(b) } }

  const edit = async (user: ReturnType<typeof open>) => { await user.click(await screen.findByRole('button', { name: 'Make edits' })); return region('Your draft') }
  const BRANCH = 'draft/edits-to-start-the-ovens-earlier'
  /** What a check before publishing finds, and what GitHub has once it's sent. */
  const changes = (files: string[], plan: object = { approvals: [{ about: 'Kitchen', gate: false, ask: { login: 'riley', name: 'Riley Stone' }, orElse: [] }], others: [], canSkip: false }) => {
    api.system.submitCheck.mockResolvedValue({ ok: true, check: { files: files.map(path => ({ path, status: 'modified' })), checks: [], found: [], plan } as never })
    api.git.prDiff.mockResolvedValue({ ok: true, files, diff: '' })
  }

  it('is only for reading until someone makes edits, and then saves each change in their draft', async () => {
    const user = open(OVENS)
    await screen.findByRole('button', { name: 'Make edits' })
    expect((await region('Properties')).queryByLabelText('End')).toBeNull()
    expect(api.drafts.create).not.toHaveBeenCalled()
    expect((await edit(user)).getByText(/^You’re editing “Edits to Start the ovens earlier”/)).toBeTruthy()
    await user.click((await region('Properties')).getByRole('button', { name: /^Status: / }))
    await user.click(screen.getByRole('option', { name: 'Needs help' }))
    await waitFor(() => expect(drafted(BRANCH, 'README.md')).toContain('status: Needs help'))
    await waitFor(() => expect(world.saved[BRANCH]?.['work/projects/earlier-ovens/README.md']).toContain('status: Needs help'))
    expect(world.branches.main['work/projects/earlier-ovens/README.md']).toContain('status: In progress')
  })
  it('keeps tasks in tasks.md, to add, change and sort', async () => {
    world.branches.main['work/projects/earlier-ovens/tasks.md'] = '# Tasks\n\n## Ask the baker\n\n**Status:** In progress\n**Owner:** Sam\n**Due:** 2027-01-08\n'
    const user = open(`${OVENS}?tab=tasks`)
    expect(await (await region('Tasks')).findByText('Ask the baker')).toBeTruthy()
    await edit(user)
    await user.click((await region('Tasks')).getByRole('button', { name: 'Add a task' }))
    await user.type(screen.getByLabelText('Task'), 'Buy a timer{Enter}')
    await waitFor(() => expect(drafted(BRANCH, 'tasks.md')).toMatch(/## Ask the baker[^]*Sam[^]*## Buy a timer\n\n\*\*Status:\*\* To do/))
    await user.click(await screen.findByRole('button', { name: /^Status of Ask the baker/ }))
    await user.click(screen.getByRole('option', { name: 'Complete' }))
    await waitFor(() => expect(drafted(BRANCH, 'tasks.md')).toMatch(/## Ask the baker\n\n\*\*Status:\*\* Complete/))
  })
  it('lists tasks on the overview, and opens one with its details and notes', async () => {
    const file = 'work/projects/earlier-ovens/tasks.md'
    world.branches.main[file] = '# Tasks\n\n## Order flour\n\n**Status:** Complete\n\n## Ask the baker\n\n**Status:** In progress\n**Owner:** Sam\n**Due:** 2027-01-08\n\nAsk about Mondays.\n'
    const user = open(OVENS)
    const list = await region('Tasks')
    expect(list.getAllByRole('listitem').map(l => l.className)).toEqual(['', 'done'])
    expect(list.getAllByRole('listitem')[0].textContent).toMatch(/^Ask the baker(Due|Late, due) Jan 8/)
    await user.click(list.getByRole('link', { name: 'Ask the baker' }))
    expect(await (await region('Ask the baker')).findByText('Ask about Mondays.')).toBeTruthy()
    expect((await region('Ask the baker')).queryByLabelText('New note')).toBeNull()
    expect((await region('Ask the baker')).getByText('Press “Make edits” to change this')).toBeTruthy()

    await edit(user)
    const task = await region('Ask the baker')
    expect(task.queryByText(/to change this$/)).toBeNull()
    await user.type(task.getByLabelText('Details'), ' And holidays.')
    await user.type(task.getByLabelText('New note'), 'Yes to Mondays.')
    await user.click(task.getByRole('button', { name: 'Add note' }))
    await waitFor(() => expect(drafted(BRANCH, 'tasks.md')).toMatch(/Ask about Mondays\. And holidays\.\n\n### Notes\n\n- \*\*\d{4}-\d\d-\d\d, Casey Lin:\*\* Yes to Mondays\./))

    const title = (await region('Ask the baker')).getByLabelText('Title')
    await user.clear(title)
    await user.type(title, 'Ask both bakers{Enter}')
    expect((await region('Ask both bakers')).getByLabelText('Details')).toBeTruthy()
    await waitFor(() => expect(where()).toContain('task=Ask+both+bakers'))
    await user.click((await region('Ask both bakers')).getByRole('button', { name: 'Delete task' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(drafted(BRANCH, 'tasks.md')).toBe('# Tasks\n\n## Order flour\n\n**Status:** Complete\n'))
    expect((await region('Tasks')).queryByText('Ask both bakers')).toBeNull()
  })
  it('shows tasks.md as it’s written, and lets someone change it there', async () => {
    const text = '# Tasks\n\n## Order flour\n\n**Status:** To do\n'
    world.branches.main['work/projects/earlier-ovens/tasks.md'] = text
    const user = open(`${OVENS}?tab=tasks`)
    await user.click(await screen.findByRole('button', { name: 'Markdown' }))
    expect(screen.getByLabelText('tasks.md').textContent).toBe(text.trim())
    await edit(user)
    await user.click(await screen.findByRole('button', { name: 'Markdown' }))
    await user.type(await screen.findByRole('textbox', { name: 'tasks.md' }), '**Due:** 2027-02-01')
    await waitFor(() => expect(drafted(BRANCH, 'tasks.md')).toContain('**Status:** To do\n**Due:** 2027-02-01'), { timeout: 4000 })
    await user.click(screen.getByRole('button', { name: 'List' }))
    expect((await region('Tasks')).getByText('Feb 1, 2027')).toBeTruthy()
  })
  it('publishes a manager’s work files through the company’s server, without a review', async () => {
    changes(['work/projects/earlier-ovens/README.md'])
    api.server.ask.mockImplementation(async call => call === 'publishWork' ? { ok: true, value: { published: true } } : { ok: false, reason: 'offline', error: '' })
    const user = open(OVENS)
    await user.click((await edit(user)).getByRole('button', { name: 'Push your changes' }))
    expect(await screen.findByText('Published. Everyone sees your changes now.')).toBeTruthy()
    expect(api.server.ask).toHaveBeenCalledWith('publishWork', 'demo', 7, 'c1')
    expect(api.git.mergePR).not.toHaveBeenCalled()
  })
  it('lets a manager ask for a review, and checks before publishing what nobody has answered', async () => {
    changes(['work/projects/earlier-ovens/README.md'])
    api.server.ask.mockImplementation(async call => call === 'publishWork' ? { ok: true, value: { published: true } } : { ok: false, reason: 'offline', error: '' })
    const user = open(OVENS)
    await user.click((await edit(user)).getByRole('button', { name: 'Ask for a review' }))
    expect(await screen.findByRole('heading', { name: 'Submit for review' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    world.pr = { number: 7, title: 'Edits', body: '', state: 'OPEN', draft: false, reviewState: 'in_review', reviewers: ['riley'] }
    const push = () => user.click(screen.getByRole('button', { name: 'Push your changes' }))
    await push()
    await user.click(await screen.findByRole('button', { name: 'Add to the review' }))
    expect(await screen.findByRole('heading', { name: 'Add to review' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(api.server.ask).not.toHaveBeenCalledWith('publishWork', expect.anything(), expect.anything(), expect.anything())

    await push()
    await user.click(await screen.findByRole('button', { name: 'Publish without an answer' }))
    expect(await screen.findByText('Published. Everyone sees your changes now.')).toBeTruthy()
  })
  it.each([
    ['anything outside the work folder', 'manager', ['work/projects/earlier-ovens/README.md', 'reference/guide.md'], undefined],
    ['a user’s changes', 'user', ['work/projects/earlier-ovens/README.md'], undefined],
    ['what a gate protects', 'manager', ['work/pay.md'], { approvals: [{ about: 'Money', gate: true, ask: { login: 'riley', name: 'Riley Stone' }, orElse: [] }], others: [], canSkip: false }],
  ] as const)('sends %s for review instead', async (_, role, files, plan) => {
    changes([...files], plan)
    const user = open(OVENS, role)
    await user.click((await edit(user)).getByRole('button', { name: 'Push your changes' }))
    expect(await screen.findByRole('heading', { name: 'Submit for review' })).toBeTruthy()
    expect(api.git.createPR).not.toHaveBeenCalled()
    expect(api.server.ask).not.toHaveBeenCalledWith('publishWork', expect.anything(), expect.anything(), expect.anything())
  })
  it('shows the draft that’s open, and the Live Version when asked', async () => {
    working('draft/monday-rota')
    world.branches['draft/monday-rota']['work/projects/earlier-ovens/README.md'] = world.branches.main['work/projects/earlier-ovens/README.md'].replace('AI-ify', 'Team Rollout')
    const user = open(OVENS)
    expect((await region('Your draft')).getByText('You’re editing “Monday Rota”.')).toBeTruthy()
    expect((await region('Properties')).getByRole('button', { name: /^Stage: Team Rollout/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Make edits' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'See the Live Version' }))
    expect((await region('Properties')).getByText('AI-ify')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'View your draft' }))
    await user.click(await screen.findByRole('button', { name: 'Open in the editor' }))
    await waitFor(() => expect(where()).toBe(EDITOR))
  })
  it('opens any of several drafts in the editor from the list', async () => {
    working('draft/one', 'draft/two')
    const user = open(OVENS)
    expect((await region('Your draft')).getByText(/^You’re editing “.*”, one of your 2 drafts/)).toBeTruthy()
    await user.click((await region('Drafts')).getByRole('button', { name: 'Open One in the editor' }))
    await waitFor(() => expect(where()).toBe(EDITOR))
    expect(rememberedDraft('demo')).toBe('draft/one')
  })
  it('puts a new link in a draft, never in the Live Version', async () => {
    const user = open(OVENS)
    await user.click(await screen.findByRole('button', { name: 'Add' }))
    await user.type(screen.getByLabelText('Web address'), 'http://not-safe.example.com')
    expect((screen.getByRole('button', { name: 'Add link' }) as HTMLButtonElement).disabled).toBe(true)
    await user.clear(screen.getByLabelText('Web address'))
    await user.type(screen.getByLabelText('Web address'), 'https://photos.example.com/ovens')
    await user.click(screen.getByRole('button', { name: 'Add link' }))
    expect(await region('Your draft')).toBeTruthy()
    const [branch] = Object.keys(world.branches).filter(b => b !== 'main')
    expect(drafted(branch, 'README.md')).toContain('[photos.example.com](https://photos.example.com/ovens)')
    expect(drafted(branch, 'README.md')).toContain('[Oven rota]')
    expect(world.branches.main['work/projects/earlier-ovens/README.md']).not.toContain('photos')
    // The next one goes in the same draft.
    await user.click(await screen.findByRole('button', { name: 'Add' }))
    await user.type(screen.getByLabelText('Web address'), 'https://till.example.com')
    await user.click(screen.getByRole('button', { name: 'Add link' }))
    await waitFor(() => expect(drafted(branch, 'README.md')).toContain('till.example.com'))
    expect(api.drafts.create).toHaveBeenCalledTimes(1)
  })
  it('makes a missing plan in the draft, to fill in right there', async () => {
    delete world.branches.main['work/projects/earlier-ovens/plan.md']
    working('draft/one')
    const user = open(`${OVENS}?tab=plan`)
    await user.click(await screen.findByRole('button', { name: 'Write the plan' }))
    await waitFor(() => expect(drafted('draft/one', 'plan.md')).toContain('# Plan: Start the ovens earlier'))
    expect(where()).toContain('tab=plan')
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
    expect(await drafts.findByRole('button', { name: 'Open Opening Steps in the editor' })).toBeTruthy()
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
  it('is changed on its own page, in a draft', async () => {
    const user = open(NOON, 'admin', 'riley', 'Riley Stone')
    await user.click(await screen.findByRole('button', { name: 'Make edits' }))
    const order = (await region('Properties')).getByLabelText('Order')
    await user.type(order, '2')
    await user.tab()
    await waitFor(() => expect(world.branches['draft/edits-to-sell-out-by-noon']['work/breakthroughs/sell-out-by-noon/breakthrough.md']).toMatch(/^order: '?2'?$/m))
  })
})

describe('your work', () => {
  it('has only your own projects and open tasks', async () => {
    world.branches.main['work/projects/count-sales/tasks.md'] = `# Tasks\n\n## Ask about the till\n\n**Status:** To do\n**Owner:** Casey Lin\n\n## Already done\n\n**Status:** Complete\n**Owner:** Casey Lin\n\n## Sam’s own\n\n**Status:** To do\n**Owner:** Sam\n`
    open('/my-work')
    expect(await screen.findByText('Ask about the till')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Start the ovens earlier' })).toBeTruthy()
    for (const gone of ['Already done', 'Sam’s own', 'A new sign for the door']) expect(screen.queryByText(gone)).toBeNull()
  })
})

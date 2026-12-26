import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { ToastProvider } from '../../components/Toast'
import { CompanyContext } from '../../hooks/useCompany'
import { longDate } from '../../planning/planItems'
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
  const BRANCH = 'draft/update-start-the-ovens-earlier'

  it('can’t be finished, extended or stopped without saying why', async () => {
    const user = open(OVENS)
    await user.click(await screen.findByRole('button', { name: 'Ask for more time' }))
    const save = () => screen.getByRole('button', { name: 'Save the update' }) as HTMLButtonElement
    expect(save().disabled).toBe(true)
    await user.type(screen.getByLabelText(/How much more, why/), '   ')
    expect(save().disabled).toBe(true)
    await user.type(screen.getByLabelText(/How much more, why/), 'Mondays need another person.')
    fireEvent.change(screen.getByLabelText(/New end date/), { target: { value: inDays(10) } })
    await user.click(save())
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Ask for more time' })).toBeNull())
    const updates = drafted(BRANCH, 'updates.md')
    expect(updates).toContain(`**Decision:** More time, to ${longDate(inDays(10))}. Asked for by Casey Lin.\n**Why:** Mondays need another person.`)
    expect(updates).toContain('Two people said yes')
    expect(drafted(BRANCH, 'README.md')).toContain(inDays(10))
    expect(screen.queryByText('What should happen?')).toBeNull()
    expect(world.branches.main['work/projects/earlier-ovens/README.md']).not.toContain(inDays(10))
  })
  it('asks for the same reason when it’s finished from its status', async () => {
    const user = open(OVENS, 'admin', 'riley', 'Riley Stone')
    await user.click(await screen.findByRole('button', { name: /^Status:/ }))
    await user.click(screen.getByRole('option', { name: 'Completed' }))
    await user.type(await screen.findByLabelText(/What changed, and who looks after it now/), 'All ovens start at five.')
    await user.click(screen.getByRole('button', { name: 'Save the update' }))
    await waitFor(() => expect(drafted(BRANCH, 'README.md')).toContain('status: Done'))
    expect(drafted(BRANCH, 'updates.md')).toContain('Finished. Decided by Riley Stone.')
  })
  it('lets an owner confirm an update, once', async () => {
    const user = open(OVENS)
    await user.click(await screen.findByRole('button', { name: 'Looks right' }))
    expect(await screen.findByText('Confirmed by Casey Lin')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Looks right' })).toBeNull()
    expect(drafted(BRANCH, 'updates.md').match(/Confirmed by/g)).toHaveLength(2)
  })
  it('keeps every change in the same draft', async () => {
    const user = open(OVENS)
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
  })
  it('shows its work, and links a draft that’s already going', async () => {
    world.branches['draft/opening-steps'] = { ...world.branches.main, 'readmes/opening.md': '# Opening' }
    world.folders.add('draft/opening-steps')
    const user = open(OVENS)
    const drafts = await region('Drafts')
    expect(drafts.getByText('New rota for the first oven')).toBeTruthy()
    await user.click(drafts.getByRole('button', { name: 'Link a draft' }))
    await user.click(screen.getByRole('radio', { name: /Opening Steps/ }))
    await user.click(screen.getByRole('button', { name: 'Link it' }))
    expect(await drafts.findByRole('button', { name: 'Open Opening Steps' })).toBeTruthy()
    expect(drafted(BRANCH, 'drafts/opening-steps.md')).toContain('draft: draft/opening-steps')
  })
  it('makes a draft started here part of the project', async () => {
    const user = open(OVENS)
    await user.click(await screen.findByRole('button', { name: 'Start a draft' }))
    await user.click(screen.getByRole('radio', { name: 'Edit it myself' }))
    await user.type(screen.getByPlaceholderText('A few words, like a title'), 'Monday rota')
    await user.click(screen.getByRole('button', { name: 'Create draft' }))
    await waitFor(() => expect(where()).toBe('/system/demo'))
    expect(drafted('draft/monday-rota', 'drafts/monday-rota.md')).toContain('title: Monday rota')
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
  it('opens Claude on the project’s draft, and makes none without the Claude app', async () => {
    api.claude.installed.mockResolvedValueOnce({ desktop: false, terminal: false })
    const user = open(`${OVENS}?tab=plan`)
    const box = await screen.findByLabelText('Ask Claude to change the plan')
    await user.type(box, 'Add a test week{Enter}')
    await waitFor(() => expect(api.claude.open).toHaveBeenCalledTimes(1))
    expect(api.drafts.create).not.toHaveBeenCalled()
    await user.type(box, '{Enter}')
    await waitFor(() => expect(api.claude.open).toHaveBeenCalledTimes(2))
    expect(api.claude.open.mock.calls[1]).toEqual(['/demo/drafts/update-start-the-ovens-earlier', 'desktop', expect.stringContaining('The file to change: work/projects/earlier-ovens/plan.md')])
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
    await user.click(await screen.findByRole('button', { name: 'Now: 72%' }))
    await user.clear(screen.getByLabelText('Now'))
    await user.type(screen.getByLabelText('Now'), '75%{Enter}')
    expect(await screen.findByRole('button', { name: 'Now: 75%' })).toBeTruthy()
    expect(world.branches['draft/update-sell-out-by-noon']['work/breakthroughs/sell-out-by-noon/breakthrough.md']).toContain('now: 75%')
  })
})

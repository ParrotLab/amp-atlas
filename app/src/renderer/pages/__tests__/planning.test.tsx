import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { ToastProvider } from '../../components/Toast'
import { CompanyContext } from '../../hooks/useCompany'
import { rememberedDraft } from '../../utils/openVersion'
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
  it('reminds a manager of a project without a recent update, and lets only admins add a breakthrough', async () => {
    world.branches.main['work/projects/earlier-ovens/updates.md'] = `# Updates\n\n## ${inDays(-9)}\n\n**Status:** On track\n`
    open('/planning')
    expect(await screen.findByText('Start the ovens earlier needs an update')).toBeTruthy()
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
  const EDITOR = `/system/demo?open=${encodeURIComponent('work/projects/earlier-ovens/README.md')}`
  const working = (...branches: string[]) => { for (const b of branches) { world.branches[b] = { ...world.branches.main, 'work/projects/earlier-ovens/notes.md': b }; world.folders.add(b) } }

  it('is only for reading, and says where to change something', async () => {
    const user = open(OVENS)
    await screen.findByRole('button', { name: 'Start a draft' })
    const properties = await region('Properties')
    expect(properties.queryByRole('button')).toBeNull()
    await user.click(properties.getByText('AI-ify'))
    expect(properties.getByRole('status').textContent).toBe('Make edits in a draft')
    for (const gone of [/update/i, /finish/i, /more time/i, /stop/i, 'Looks right']) expect(screen.queryByRole('button', { name: gone })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Your draft' })).toBeNull()
    expect(api.drafts.create).not.toHaveBeenCalled()
  })
  it('starts a draft that’s part of it, and opens that in the editor', async () => {
    const user = open(OVENS)
    await user.click(await screen.findByRole('button', { name: 'Start a draft' }))
    await user.type(screen.getByLabelText('What are you changing?'), 'Monday rota')
    await user.click(screen.getByRole('button', { name: 'Start' }))
    await waitFor(() => expect(where()).toBe(EDITOR))
    expect(drafted('draft/monday-rota', 'drafts/monday-rota.md')).toContain('title: Monday rota')
  })
  it('shows the draft that’s open, and the Live Version when asked', async () => {
    working('draft/monday-rota')
    world.branches['draft/monday-rota']['work/projects/earlier-ovens/README.md'] = world.branches.main['work/projects/earlier-ovens/README.md'].replace('AI-ify', 'Team Rollout')
    const user = open(OVENS)
    expect((await region('Your draft')).getByText('You have an open draft, “Monday Rota”, and you’re viewing it.')).toBeTruthy()
    expect((await region('Properties')).getByText('Team Rollout')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Start a draft' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'See the Live Version' }))
    expect((await region('Properties')).getByText('AI-ify')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'View your draft' }))
    await user.click(await screen.findByRole('button', { name: 'Open in the editor' }))
    await waitFor(() => expect(where()).toBe(EDITOR))
  })
  it('opens any of several drafts in the editor from the list', async () => {
    working('draft/one', 'draft/two')
    const user = open(OVENS)
    expect((await region('Your draft')).getByText(/^You have 2 open drafts, and you’re viewing/)).toBeTruthy()
    await user.click((await region('Drafts')).getByRole('button', { name: 'Open One' }))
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
  it('makes a missing plan in the draft, and opens it in the editor', async () => {
    delete world.branches.main['work/projects/earlier-ovens/plan.md']
    working('draft/one')
    const user = open(`${OVENS}?tab=plan`)
    await user.click(await screen.findByRole('button', { name: 'Write the plan' }))
    await waitFor(() => expect(where()).toContain('plan.md'))
    expect(drafted('draft/one', 'plan.md')).toContain('# Plan: Start the ovens earlier')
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
  it('is changed in the editor', async () => {
    const user = open(NOON)
    await user.click(await screen.findByRole('button', { name: 'Start a draft' }))
    await user.type(screen.getByLabelText('What are you changing?'), 'New number{Enter}')
    await waitFor(() => expect(where()).toBe(`/system/demo?open=${encodeURIComponent('work/breakthroughs/sell-out-by-noon/breakthrough.md')}`))
    expect(rememberedDraft('demo')).toBe('draft/new-number')
  })
})

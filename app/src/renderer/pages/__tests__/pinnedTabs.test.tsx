import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Role } from '../../../shared/company/schema'
import SystemOverview from '../SystemOverview'
import { ToastProvider } from '../../components/Toast'
import { CompanyContext } from '../../hooks/useCompany'
import { forgetEverySystem } from '../../hooks/useEverySystem'
import { forgetWork, workChanged } from '../../hooks/useWork'
import { saveSystems } from '../../utils/systemStore'
import { createFakeApi, ROOT } from './fakeApi'

vi.mock('../../components/FileViewer', () => ({
  default: (p: { filePath?: string }) => <section aria-label="Open file" data-path={p.filePath ?? ''} />,
}))

const COUNT = '.claude/skills/baking__count-loaves-playbook/SKILL.md'

beforeEach(() => {
  localStorage.clear()
  forgetEverySystem()
  forgetWork()
  Element.prototype.scrollIntoView = () => {}
  saveSystems([{ id: 'demo', name: 'Demo System', folderPath: ROOT, icon: 'book', gradient: '' }])
  const { api, world } = createFakeApi()
  Object.assign(world.branches.main, {
    [COUNT]: '---\ndescription: Counts\nrun-mode: interactive\n---\n',
    '.claude/agents/oven-agent.md': '---\ndescription: Bakes\nskills: baking__lost-playbook\n---\n',
  })
  ;(window as unknown as { api: unknown }).api = api
})
afterEach(() => { cleanup() })

const open = (path = '/system/demo', role: Role = 'admin') => render(
  <CompanyContext value={{ membership: { repo: 'larkspur-bakery/company_system', company: 'Larkspur Bakery', person: { login: 'larkspur-riley', name: 'Riley Ash', role }, systems: [], closed: [] }, progress: null, updating: false, updatedAt: null, sync: vi.fn() }}>
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}><Routes><Route path="/system/:systemId" element={<SystemOverview />} /></Routes></MemoryRouter>
    </ToastProvider>
  </CompanyContext>,
)
const shown = async () => (await screen.findByLabelText('Open file')).getAttribute('data-path')

it('keeps the map and the overview beside the open files, and goes back to the same file', async () => {
  open(`/system/demo?open=${encodeURIComponent(COUNT)}`)
  await userEvent.click(await screen.findByRole('button', { name: 'Map' }))
  const map = within(screen.getByRole('group', { name: 'Map of Demo System' }))
  // Points out the open file without covering the map with its card.
  expect(map.getByRole('button', { name: 'Count loaves, playbook' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.queryByRole('complementary', { name: 'Count loaves' })).toBeNull()

  await userEvent.click(map.getByRole('button', { name: 'Count loaves, playbook' }))
  expect(await shown()).toBe(`${ROOT}/${COUNT}`)
})

it('shows managers how to set up numbers for a system without any, and nobody else', async () => {
  const { read } = window.api.system
  window.api.system.read = async folder => ({ ...await read(folder), id: 'kitchen' })
  const steps = { name: 'Set up numbers for Demo System' }
  open('/system/demo', 'manager')
  await userEvent.click(await screen.findByRole('button', { name: 'Overview' }))
  const card = within(await screen.findByRole('region', steps))
  expect(card.getAllByRole('listitem')).toHaveLength(4)
  expect(card.getByText(/config\/systems\/kitchen\.yaml/)).toBeTruthy()
  cleanup()
  open('/system/demo', 'user')
  await userEvent.click(await screen.findByRole('button', { name: 'Overview' }))
  await screen.findByRole('region', { name: 'Waiting in an inbox' })
  expect(screen.queryByRole('region', steps)).toBeNull()
})

it('puts every KPI of the system on its overview, the main one first', async () => {
  const { read } = window.api.system
  const kpi = { unit: 'number' as const, better: 'higher' as const }
  window.api.system.read = async folder => ({ ...await read(folder), metrics: {
    timeZone: 'UTC',
    kpis: [{ ...kpi, metric: 'loaves', name: 'Loaves sold', subSystem: 'baking', target: 40 }, { ...kpi, metric: 'visits', name: 'Shop visits', subSystem: 'shop', target: 9 }],
  } })
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Overview' }))
  await screen.findByRole('region', { name: 'Loaves sold' })
  const names = screen.getAllByRole('region').map(r => r.getAttribute('aria-label'))
  expect(names.indexOf('Shop visits')).toBe(names.indexOf('Loaves sold') + 1)
})

it('lists the drafts waiting for a review, and never says there are none when GitHub didn’t answer', async () => {
  const listPRs = vi.fn(async () => ({ ok: false, error: 'GitHub is busy.', prs: [] as unknown[] }))
  window.api.git.listPRs = listPRs as unknown as typeof window.api.git.listPRs
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Overview' }))
  const waiting = within(await screen.findByRole('region', { name: 'Waiting in an inbox' }))
  expect(await waiting.findByText(/couldn’t reach GitHub/)).toBeTruthy()
  expect(waiting.queryByText(/Nothing is waiting/)).toBeNull()

  const at = new Date().toISOString()
  listPRs.mockResolvedValue({ ok: true, error: '', prs: [{ number: 4, title: 'Open at 8', body: '', draft: false, author: { login: 'larkspur-riley', name: '' }, headRefName: 'draft/open', reviewState: 'in_review', requestedReviewers: [], createdAt: at, updatedAt: at, files: [COUNT], changedFiles: 1, reviewDetails: [], url: '' }] })
  workChanged()
  expect(await waiting.findByText('Open at 8')).toBeTruthy()
})

it('puts the overview first, and says how many agents and open drafts there are', async () => {
  const day = new Date().toISOString()
  const project = (name: string, more = {}) => ({ path: `work/projects/${name}`, open: `work/projects/${name}/README.md`, name, owner: null, state: null, approved: true, changedAt: day, ...more })
  window.api.system.work = vi.fn(async () => ({ ok: true, published: [], projects: [project('Shelves'), project('ovens'), project('Old sign', { state: 'done' as const })], drafts: [{ branch: 'draft/a', files: ['work/projects/ovens/plan.md'], changedAt: day }] }))
  open()
  const tabs = (await screen.findAllByRole('button', { name: /^(Overview|Map)$/ })).map(b => b.textContent)
  expect(tabs).toEqual(['Overview', 'Map'])
  await userEvent.click(screen.getByRole('button', { name: 'Overview' }))
  const projects = within(await screen.findByRole('region', { name: 'Active projects' }))
  await projects.findByText('ovens')
  expect(projects.getAllByRole('link').map(l => l.textContent)).toEqual([expect.stringMatching(/^ovens1 open draft/), expect.stringMatching(/^Shelves/)])
  expect(within(screen.getByRole('region', { name: 'Sub-systems' })).getByText(/playbook · \d+ agents?/)).toBeTruthy()
  const regions = screen.getAllByRole('region').map(r => r.getAttribute('aria-label'))
  expect(regions.indexOf('Waiting in an inbox')).toBeLessThan(regions.indexOf('Active projects'))
})

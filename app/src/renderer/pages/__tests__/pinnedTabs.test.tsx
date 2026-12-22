import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import SystemOverview from '../SystemOverview'
import { ToastProvider } from '../../components/Toast'
import { forgetEverySystem } from '../../hooks/useEverySystem'
import { forgetWork } from '../../hooks/useWork'
import { setNewLook } from '../../utils/newLook'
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
  setNewLook(true)
  Element.prototype.scrollIntoView = () => {}
  saveSystems([{ id: 'demo', name: 'Demo System', folderPath: ROOT, icon: 'book', gradient: '' }])
  const { api, world } = createFakeApi()
  Object.assign(world.branches.main, {
    [COUNT]: '---\ndescription: Counts\nrun-mode: interactive\n---\n',
    '.claude/agents/oven-agent.md': '---\ndescription: Bakes\nskills: baking__lost-playbook\n---\n',
  })
  ;(window as unknown as { api: unknown }).api = api
})
afterEach(() => { cleanup(); setNewLook(false) })

const open = (path = '/system/demo') => render(
  <ToastProvider>
    <MemoryRouter initialEntries={[path]}><Routes><Route path="/system/:systemId" element={<SystemOverview />} /></Routes></MemoryRouter>
  </ToastProvider>,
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

it('says what needs fixing, and opens the file where it’s fixed', async () => {
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Overview' }))
  const health = within(await screen.findByRole('region', { name: 'Health check' }))
  expect(health.getByText('Oven agent runs baking__lost-playbook, which isn’t in this system.')).toBeTruthy()
  await userEvent.click(health.getByRole('link', { name: 'Open .claude/agents/oven-agent.md', hidden: true }))
  expect(await shown()).toBe(`${ROOT}/.claude/agents/oven-agent.md`)
})

it('puts every KPI of the system on its overview, the main one first', async () => {
  const { read } = window.api.system
  const kpi = { unit: 'number' as const, better: 'higher' as const }
  window.api.system.read = async folder => ({ ...await read(folder), metrics: {
    timeZone: 'UTC', values: [],
    kpis: [{ ...kpi, metric: 'loaves', name: 'Loaves sold', subSystem: 'baking', target: 40 }, { ...kpi, metric: 'visits', name: 'Shop visits', subSystem: 'shop', target: 9 }],
  } })
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Overview' }))
  await screen.findByRole('region', { name: 'Loaves sold' })
  const names = screen.getAllByRole('region').map(r => r.getAttribute('aria-label'))
  expect(names.indexOf('Shop visits')).toBe(names.indexOf('Loaves sold') + 1)
})

it('isn’t there in the old look', async () => {
  setNewLook(false)
  open()
  await screen.findByLabelText('Open file')
  expect(screen.queryByRole('button', { name: 'Overview' })).toBeNull()
})

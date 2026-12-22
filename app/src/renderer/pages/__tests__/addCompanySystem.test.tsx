import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Role } from '../../../shared/company/schema'
import type { RepoLook } from '../../../shared/company/newSystem'
import { ToastProvider } from '../../components/Toast'
import { CompanyContext } from '../../hooks/useCompany'
import { setNewLook } from '../../utils/newLook'
import { applyCompanySystems } from '../../utils/systemStore'
import SystemsList from '../SystemsList'

const SHOP = 'larkspur-bakery/shop_system'
const look: RepoLook = {
  repo: SHOP, subSystems: [{ id: 'counter', name: 'Counter' }], playbooks: 2, sops: 1, agents: [],
  checks: [{ about: 'The standard files are there', problems: [{ file: null, message: 'There’s no CLAUDE.md.' }] }],
  managers: [{ login: 'larkspur-riley', name: 'Riley Ash', sees: true }, { login: 'larkspur-morgan', name: 'Morgan Vale', sees: false }],
  seenBy: ['Riley Ash'], taken: ['#8b2bff'],
}
const api = {
  repos: vi.fn(async () => ({ ok: true, repos: [{ repo: SHOP, private: false, updatedAt: null }] })),
  look: vi.fn(async (): Promise<{ ok: boolean; error?: string; look?: RepoLook }> => ({ ok: true, look })),
  addSystem: vi.fn(async () => ({ ok: true, id: 'shop' })),
}
// The first update was already running, so only the second one brings the new system.
let updates = 0
const sync = vi.fn(async () => {
  if (++updates > 1) applyCompanySystems([{ id: 'shop', name: 'Shop', color: '#ff7b00', folder: '/demo/shop' }], ['shop'])
})

beforeEach(() => {
  localStorage.clear()
  setNewLook(true)
  updates = 0
  ;(window as unknown as { api: unknown }).api = { company: api }
})
afterEach(() => { cleanup(); setNewLook(false); vi.clearAllMocks() })

const show = (role: Role) => render(
  <MemoryRouter>
    <CompanyContext value={{ membership: { repo: 'larkspur-bakery/company_system', company: 'Larkspur Bakery', person: { login: 'larkspur-riley', name: 'Riley Ash', role }, systems: [], closed: [] }, progress: null, updating: false, updatedAt: null, sync }}>
      <ToastProvider><Routes><Route path="/" element={<SystemsList />} /><Route path="/system/shop" element={<p>The shop opened</p>} /></Routes></ToastProvider>
    </CompanyContext>
  </MemoryRouter>,
)

it('takes an admin from a repo to an open system', async () => {
  const user = userEvent.setup()
  show('admin')
  await user.click(screen.getByRole('button', { name: /company system/ }))
  await user.click(await screen.findByRole('radio', { name: /shop_system/ }))
  expect(screen.getByText(/Anyone on the internet can read/)).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Check it' }))
  expect(await screen.findByText('2 playbooks, 1 SOP')).toBeTruthy()
  expect(screen.getByText('There’s no CLAUDE.md.')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Continue' }))

  const add = screen.getByRole('button', { name: 'Add to Atlas' }) as HTMLButtonElement
  expect(add.disabled).toBe(true)
  await user.click(screen.getByRole('button', { name: /^Manager/ }))
  await user.click(screen.getByRole('option', { name: 'Morgan Vale' }))
  expect(screen.getByText(/Morgan Vale can’t open it yet/)).toBeTruthy()
  await user.click(add)
  expect(await screen.findByText('The shop opened')).toBeTruthy()
  expect(api.addSystem).toHaveBeenCalledWith({ repo: SHOP, name: 'Shop System', summary: '', color: '#ff7b00', manager: 'larkspur-morgan' })
  expect(sync).toHaveBeenCalledTimes(2)
})

it('stays on the repo when it can’t be checked', async () => {
  api.look.mockResolvedValueOnce({ ok: false, error: 'This repo is empty.' })
  const user = userEvent.setup()
  show('admin')
  await user.click(screen.getByRole('button', { name: /company system/ }))
  await user.click(await screen.findByRole('radio', { name: /shop_system/ }))
  await user.click(screen.getByRole('button', { name: 'Check it' }))
  expect((await screen.findByRole('alert')).textContent).toBe('This repo is empty.')
  expect(screen.getByRole('button', { name: 'Check it' })).toBeTruthy()
})

it('isn’t offered to anyone else', () => {
  show('manager')
  expect(screen.queryByRole('button', { name: /company system/ })).toBeNull()
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Membership } from '../../../shared/company/membership'
import { ToastProvider } from '../../components/Toast'
import { CompanyContext, type CompanyNow } from '../../hooks/useCompany'
import { TEXT_SIZES } from '../../utils/editorSetting'
import { getFileListSetting } from '../../utils/fileListSetting'
import { setNewLook } from '../../utils/newLook'
import { saveSystems } from '../../utils/systemStore'
import ClosedSystem from '../ClosedSystem'
import NewSettings, { aboutCopies } from '../NewSettings'
import { createFakeApi, ROOT } from './fakeApi'

const kitchen = { id: 'kitchen', name: 'Kitchen', repo: 'larkspur-bakery/kitchen_system', color: '#E06800', subSystems: 2, manager: 'Morgan Vale' }
const membership: Membership = {
  repo: 'larkspur-bakery/company_system',
  company: 'Larkspur Bakery',
  person: { login: 'larkspur-casey', name: 'Casey Lin', role: 'manager' },
  systems: [kitchen],
  closed: [{ id: 'orders', name: 'Orders', manager: 'Riley Stone' }],
}
const sync = vi.fn(async () => {})
const now = (over: Partial<CompanyNow> = {}): CompanyNow => ({ membership, progress: null, updating: false, updatedAt: null, sync, ...over })

let api: ReturnType<typeof createFakeApi>['api']
beforeEach(() => {
  localStorage.clear()
  setNewLook(true)
  sync.mockClear()
  api = createFakeApi().api
  ;(window as unknown as { api: unknown }).api = { ...api, app: { version: async () => '2.0.0' } }
})
afterEach(() => { cleanup(); setNewLook(false) })

const show = (path: string, company = now()) => render(
  <MemoryRouter initialEntries={[path]}>
    <CompanyContext value={company}><ToastProvider>
      <Routes>
        <Route path="/" element={<p>Home page</p>} />
        <Route path="/settings/:section?" element={<NewSettings />} />
        <Route path="/system/orders" element={<ClosedSystem id="orders" />} />
        <Route path="/system/kitchen" element={<ClosedSystem id="kitchen" />} />
        <Route path="/system/old" element={<ClosedSystem id="old" />} />
      </Routes>
    </ToastProvider></CompanyContext>
  </MemoryRouter>,
)

describe('personal settings', () => {
  it('opens on the account, with the person’s role and their Claude', async () => {
    const user = userEvent.setup()
    show('/settings')
    expect(screen.getByText('Casey Lin')).toBeTruthy()
    expect(screen.getByText('Manager')).toBeTruthy()
    expect(await screen.findByText('On this computer')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Update now' }))
    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('keeps the choices about files and documents', async () => {
    const user = userEvent.setup()
    show('/settings')
    await user.click(screen.getByRole('link', { name: 'Editor' }))
    await user.click(screen.getByRole('radio', { name: /By sub-system/ }))
    await user.click(screen.getByRole('checkbox', { name: /Show properties/ }))
    await user.click(screen.getByRole('button', { name: 'Text size: Normal' }))
    expect(screen.getAllByRole('option')).toHaveLength(Object.keys(TEXT_SIZES).length)
    await user.click(screen.getByRole('option', { name: 'Large' }))

    expect(getFileListSetting().arrangement).toBe('sub-systems')
    expect(JSON.parse(localStorage.getItem('amp-atlas-editor')!)).toEqual({ textSize: 'large', showProperties: false })
  })

  it('only offers to remove systems the person added themselves', () => {
    saveSystems([
      { id: 'kitchen', name: 'Kitchen', folderPath: ROOT, icon: 'layers', gradient: '', company: 'kitchen' },
      { id: 'mine', name: 'My notes', folderPath: '/demo/notes', icon: 'layers', gradient: '' },
    ])
    show('/settings/systems')
    expect(screen.getByText('Kitchen')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(1)
  })

  it('says how the copies are doing', () => {
    const systems = [{ ...kitchen, state: 'failed' as const, percent: 0, message: 'You’re offline.' }]
    expect(aboutCopies(now({ updating: true }))).toBe('Updating…')
    expect(aboutCopies(now({ progress: { settings: { state: 'ready', percent: 100 }, systems } }))).toBe('Kitchen didn’t update. You’re offline.')
    expect(aboutCopies(now({ updatedAt: new Date(2026, 0, 5, 9, 30) }))).toMatch(/^1 system, up to date at 9:30/)
  })
})

describe('a system that can’t be opened', () => {
  it('says who manages it and helps with asking', async () => {
    const user = userEvent.setup()
    show('/system/orders')
    expect(screen.getByRole('heading', { name: 'Orders isn’t shared with you' })).toBeTruthy()
    expect(screen.getByText('Riley Stone manages this system')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Copy a message to ask' }))
    expect(await navigator.clipboard.readText()).toContain('access to Orders in Atlas? My GitHub username is larkspur-casey')
    await user.click(screen.getByRole('button', { name: 'Back to Home' }))
    expect(screen.getByText('Home page')).toBeTruthy()
  })

  it('offers another try when it hasn’t been downloaded', async () => {
    const user = userEvent.setup()
    show('/system/kitchen')
    expect(screen.getByRole('heading', { name: 'Kitchen isn’t on this computer yet' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(sync).toHaveBeenCalled()
  })

  it('says when it is gone', () => {
    show('/system/old')
    expect(screen.getByRole('heading', { name: 'This system isn’t here anymore' })).toBeTruthy()
  })
})

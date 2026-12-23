import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Role } from '../../../shared/company/schema'
import type { CompanySettings } from '../../../shared/company/settingsEditor'
import { ToastProvider } from '../../components/Toast'
import { CompanyContext } from '../../hooks/useCompany'
import { forgetServer } from '../../hooks/useServer'
import { connectedTools } from '../../utils/tools'
import NewSettings from '../NewSettings'
import { createFakeApi } from './fakeApi'
import { createFakeServer } from './fakeServer'

const settings: CompanySettings = {
  repo: 'larkspur-bakery/company_system', server: null,
  people: [{ github: 'larkspur-riley', name: 'Riley Ash', role: 'admin', systems: 'all' }, { github: 'larkspur-casey', name: 'Casey Lin', role: 'user', systems: ['kitchen'] }],
  systems: [{ id: 'kitchen', name: 'Kitchen' }, { id: 'orders', name: 'Orders' }],
  guardrails: {
    spending: { monthlyLimit: 200, oneRunLimit: 2, alertAtPercent: [50, 80] }, sending: { mostPeople: 20, mostPerHour: 10, alwaysAskWhenSensitive: true },
    agents: { canDelete: false, canPay: false, jobsNeedApprovedProject: true },
  },
  written: ['company/mission.md'],
  lastChange: { what: 'Add Orders', who: 'Riley Ash', when: new Date().toISOString() },
}
const done = async (): Promise<{ ok: boolean; error?: string }> => ({ ok: true })
const company = {
  settings: vi.fn(async (): Promise<{ ok: boolean; error?: string; settings?: CompanySettings }> => ({ ok: true, settings })),
  addPerson: vi.fn(done), changePerson: vi.fn(done), removePerson: vi.fn(done), changeGuardrails: vi.fn(done),
}
const sync = vi.fn(async () => {})
let server: ReturnType<typeof createFakeServer>
beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  server = createFakeServer()
  forgetServer()
  const { api } = createFakeApi()
  ;(window as unknown as { api: unknown }).api = { ...api, app: { version: async () => '2.0.0' }, company: { ...api.company, ...company }, server: { ask: server.ask } }
})
afterEach(() => { cleanup() })

const show = (section: string, role: Role = 'admin') => render(
  <MemoryRouter initialEntries={[`/settings/${section}`]}>
    <CompanyContext value={{ membership: { repo: settings.repo, company: 'Larkspur Bakery', person: { login: 'larkspur-riley', name: 'Riley Ash', role }, systems: [], closed: [] }, progress: null, updating: false, updatedAt: null, sync }}>
      <ToastProvider><Routes><Route path="/settings/:section?" element={<NewSettings />} /></Routes></ToastProvider>
    </CompanyContext>
  </MemoryRouter>,
)

describe('settings for admins', () => {
  it('are hidden from everyone else', () => {
    show('people', 'manager')
    expect(screen.queryByRole('link', { name: 'People & roles' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Account' })).toBeTruthy()
    expect(company.settings).not.toHaveBeenCalled()
  })

  it('say what the company shares and what isn’t there yet', async () => {
    show('company')
    expect(await screen.findByRole('button', { name: 'Open Mission and values' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Open Brand voice' })).toBeNull()
    expect(screen.getByText('Not set up yet')).toBeTruthy()
    expect(screen.getByText('Riley Ash, today: Add Orders')).toBeTruthy()
  })

  it('offer another try when they can’t be opened', async () => {
    company.settings.mockResolvedValueOnce({ ok: false, error: 'Atlas couldn’t connect.' })
    show('company')
    expect(await screen.findByText('Atlas couldn’t connect.')).toBeTruthy()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Mission and values')).toBeTruthy()
  })

  it('change someone’s role and systems, and say when that can’t be done', async () => {
    const user = userEvent.setup()
    show('people')
    await user.click(await screen.findByRole('button', { name: 'Change Casey Lin' }))
    await user.click(screen.getByRole('button', { name: 'Role: User' }))
    await user.click(screen.getByRole('option', { name: 'Manager' }))
    await user.click(screen.getByRole('checkbox', { name: 'Orders' }))
    company.changePerson.mockResolvedValueOnce({ ok: false, error: 'Someone else changed the people list just now.' })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Someone else')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(company.changePerson).toHaveBeenLastCalledWith({ github: 'larkspur-casey', name: 'Casey Lin', role: 'manager', systems: ['kitchen', 'orders'] })
    expect(await screen.findByText('Casey Lin’s settings are saved.')).toBeTruthy()
    expect(sync).toHaveBeenCalledTimes(1)
    expect(company.settings).toHaveBeenCalledTimes(2)
  })

  it('add someone, once there’s a name, a username and a system', async () => {
    const user = userEvent.setup()
    show('people')
    await user.click(await screen.findByRole('button', { name: 'Add a person' }))
    await user.type(screen.getByLabelText('Name'), 'Jo Park')
    await user.type(screen.getByLabelText('GitHub username'), '@larkspur-jo')
    const add = screen.getByRole('button', { name: 'Add' }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
    await user.click(screen.getByRole('checkbox', { name: 'All, including new ones' }))
    await user.click(add)
    expect(company.addPerson).toHaveBeenCalledWith({ github: 'larkspur-jo', name: 'Jo Park', role: 'user', systems: 'all' })
  })

  it('take someone out only after asking, and never yourself', async () => {
    const user = userEvent.setup()
    show('people')
    await user.click(await screen.findByRole('button', { name: 'Change Riley Ash' }))
    expect(screen.queryByRole('button', { name: 'Take out of Atlas' })).toBeNull()
    expect((screen.getByRole('button', { name: 'Role: Admin' }) as HTMLButtonElement).disabled).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Change Casey Lin' }))
    await user.click(screen.getByRole('button', { name: 'Take out of Atlas' }))
    expect(company.removePerson).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Take out' }))
    expect(company.removePerson).toHaveBeenCalledWith('larkspur-casey')
  })

  it('show what each person’s role allows', async () => {
    show('people')
    const row = within(await screen.findByRole('table', { name: 'What they can do' })).getByRole('row', { name: /Publish/ })
    expect(row.textContent).toBe('Publish their own draftsAfter approvalAfter approvalYes')
  })

  it('change a limit, and refuse ones that don’t make sense', async () => {
    const user = userEvent.setup()
    show('guardrails')
    const people = await screen.findByLabelText('Most people one action can reach without an admin')
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    await user.clear(people)
    await user.type(people, '50')
    expect(screen.getByRole('alert').textContent).toContain('always needs an admin')
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    await user.clear(people)
    await user.type(people, '30')
    await user.click(screen.getByRole('switch', { name: /can delete/ }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(company.changeGuardrails).toHaveBeenCalledWith({ ...settings.guardrails, sending: { ...settings.guardrails!.sending, mostPeople: 30 }, agents: { ...settings.guardrails!.agents, canDelete: true } })
    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('suggest guardrails when there are none', async () => {
    company.settings.mockResolvedValueOnce({ ok: true, settings: { ...settings, guardrails: null } })
    show('guardrails')
    expect(await screen.findByText(/no agent may run by itself/)).toBeTruthy()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Save' }))
    expect(company.changeGuardrails).toHaveBeenCalledTimes(1)
  })

  it('stop every agent after asking, and start them again', async () => {
    const user = userEvent.setup()
    show('guardrails')
    await user.click(await screen.findByRole('button', { name: 'Stop all agents' }))
    expect(server.ask).not.toHaveBeenCalledWith('stopAll', true)
    await user.click(screen.getByRole('button', { name: 'Stop them all' }))
    expect(await screen.findByText('All agents are stopped')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Start again' }))
    expect(await screen.findByText(/Nothing is lost. 2 runs open now/)).toBeTruthy()
  })

  it('never say the agents are stopped when they may not be', async () => {
    const user = userEvent.setup()
    show('guardrails')
    await user.click(await screen.findByRole('button', { name: 'Stop all agents' }))
    server.fail('offline')
    await user.click(screen.getByRole('button', { name: 'Stop them all' }))
    expect(await screen.findByText(/The agents may still be running/)).toBeTruthy()
    expect(screen.queryByText('All agents are stopped')).toBeNull()
  })

  it('leave out the stop button until there’s a server', async () => {
    server.fail('not_connected')
    show('guardrails')
    expect(await screen.findByText(/isn’t connected to a server/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Stop all agents' })).toBeNull()
  })

  it('count only connected tools', () => {
    expect(connectedTools(['Read', 'mcp__desk_mail__send', 'mcp__desk_mail__read'])).toEqual(['Desk mail'])
  })
})

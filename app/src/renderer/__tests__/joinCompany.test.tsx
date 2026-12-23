import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { CompanyStatus, Membership, SyncProgress } from '../../shared/company/membership'
import App from '../App'
import { applyCompanySystems, getSystems, saveSystems } from '../utils/systemStore'

vi.mock('../layouts/AppLayout', () => ({ default: () => <p>Atlas is open</p> }))

const kitchen = { id: 'kitchen', name: 'Kitchen', repo: 'larkspur-bakery/kitchen_system', color: '#E06800', icon: 'rocket' as const, subSystems: 2, manager: 'Morgan Vale' }
const casey: Membership = {
  repo: 'larkspur-bakery/company_system',
  company: 'Larkspur Bakery',
  person: { login: 'larkspur-casey', name: 'Casey Lin', role: 'user' },
  systems: [kitchen],
  closed: [],
}

let status: CompanyStatus
let claudeHere = true
let report: (p: SyncProgress) => void
const sync = vi.fn()
const signOut = vi.fn(async () => ({ ok: true }))

beforeEach(() => {
  localStorage.clear()
  sync.mockReset().mockResolvedValue({ ok: true, membership: casey })
  status = { state: 'found', memberships: [casey] }
  ;(window as unknown as { api: unknown }).api = {
    auth: { status: async () => ({ connected: true, everConnected: true }), signOut },
    claude: { installed: async () => ({ desktop: claudeHere, terminal: false }) },
    company: {
      status: async () => status,
      join: async () => true,
      sync,
      onProgress: (cb: typeof report) => { report = cb; return () => {} },
    },
  }
})
afterEach(() => { cleanup() })

const button = (name: string | RegExp) => screen.findByRole('button', { name })

describe('joining a company', () => {
  it('goes from the company to its systems to Atlas', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'We found your company' })).toBeTruthy()
    expect(screen.getByText(/Once someone approves one, you publish it/)).toBeTruthy()
    expect(screen.getByText('Morgan Vale')).toBeTruthy()

    await user.click(await button('Join Larkspur Bakery'))
    expect(((await button('Open Atlas')) as HTMLButtonElement).disabled).toBe(true)

    act(() => report({ settings: { state: 'ready', percent: 100 }, systems: [{ ...kitchen, state: 'downloading', percent: 40 }] }))
    expect(screen.getByRole('progressbar', { name: 'Downloading Kitchen' }).getAttribute('value')).toBe('40')
    expect(getSystems()).toEqual([])

    act(() => report({ settings: { state: 'ready', percent: 100 }, systems: [{ ...kitchen, state: 'ready', percent: 100, folder: '/atlas/kitchen' }] }))
    expect(screen.getByRole('heading', { name: 'Your systems are ready' })).toBeTruthy()
    expect(getSystems()).toMatchObject([{ id: 'kitchen', name: 'Kitchen', folderPath: '/atlas/kitchen', company: 'kitchen' }])

    await user.click(await button('Open Atlas'))
    expect(screen.getByText('Atlas is open')).toBeTruthy()
  })

  it('helps with getting Claude, and notices when it is there', async () => {
    claudeHere = false
    const user = userEvent.setup()
    render(<App />)
    await user.click(await button('Join Larkspur Bakery'))
    expect(await button('Get Claude')).toBeTruthy()
    claudeHere = true
    act(() => { window.dispatchEvent(new Event('focus')) })
    expect(await screen.findByText('Claude is on this computer')).toBeTruthy()
    expect(screen.getByText(/your Larkspur Bakery Claude account/)).toBeTruthy()
  })

  it('opens straight away for someone who joined before', async () => {
    status = { state: 'joined', membership: casey }
    render(<App />)
    expect(await screen.findByText('Atlas is open')).toBeTruthy()
    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('locks the app when an admin takes the person off the list', async () => {
    status = { state: 'joined', membership: casey }
    sync.mockImplementation(async () => { status = { state: 'none', login: 'larkspur-casey' }; return { ok: false, reason: 'removed' } })
    render(<App />)
    expect(await screen.findByText(/My GitHub username is larkspur-casey/)).toBeTruthy()
    expect(screen.queryByText('Atlas is open')).toBeNull()
  })

  it('lets a person who isn’t on a team check again or switch accounts', async () => {
    const user = userEvent.setup()
    status = { state: 'none', login: 'larkspur-casey' }
    render(<App />)
    await user.click(await button('Use a different GitHub account'))
    expect(signOut).toHaveBeenCalled()
    status = { state: 'found', memberships: [casey] }
    await user.click(await button('Check again'))
    expect(await button('Join Larkspur Bakery')).toBeTruthy()
  })
})

describe('adding the company’s systems to the list', () => {
  const ready = { id: 'kitchen', name: 'Kitchen', color: '#E06800', icon: 'rocket', folder: '/atlas/kitchen' }
  const mine = { id: 'kitchen', name: 'My notes', folderPath: '/notes', icon: 'book', gradient: '' }

  it('keeps what the person added, and never adds the same system twice', () => {
    saveSystems([mine])
    applyCompanySystems([ready], ['kitchen'])
    applyCompanySystems([ready], ['kitchen'])
    expect(getSystems().map(s => [s.id, s.name])).toEqual([['kitchen', 'My notes'], ['kitchen-2', 'Kitchen']])
  })

  it('leaves a system the person already had as they set it up', () => {
    saveSystems([{ ...mine, folderPath: ready.folder }])
    applyCompanySystems([ready], ['kitchen'])
    expect(getSystems()).toEqual([{ ...mine, folderPath: ready.folder }])
  })

  it('follows the company when it changes a system’s look, and only for systems the company added', () => {
    saveSystems([mine])
    applyCompanySystems([ready], ['kitchen'])
    applyCompanySystems([{ ...ready, icon: 'leaf', color: '#16803C' }], ['kitchen'])
    expect(getSystems().map(s => [s.icon, s.gradient.includes('#16803C')])).toEqual([['book', false], ['leaf', true]])
  })

  it('takes away only company systems the person no longer has', () => {
    saveSystems([mine])
    applyCompanySystems([ready], ['kitchen'])
    applyCompanySystems([], [])
    expect(getSystems()).toEqual([mine])
  })
})

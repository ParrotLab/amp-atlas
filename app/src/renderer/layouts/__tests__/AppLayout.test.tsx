import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AppLayout from '../AppLayout'

// Saved exactly as version 1 saves it. Atlas must find all of it without a conversion step.
const SAVED_BY_V1 = {
  'amp-atlas-systems-v2': [{ id: 'demo', name: 'Demo System', folderPath: '/demo/system', icon: 'book', gradient: '' }],
  'amp.tabs.demo.main': { tabs: [{ path: '/demo/system/README.md', name: 'README.md' }], active: '/demo/system/README.md' },
  'amp-drafts-v1': {
    demo: { 'draft/spring': { branch: 'draft/spring', title: 'Spring', state: 'active', createdAt: '2026-01-01', lastOpenedAt: '2026-01-01' } },
  },
}
const saved = () => Object.keys(SAVED_BY_V1).map(k => localStorage.getItem(k))

beforeEach(() => {
  localStorage.clear()
  for (const [k, v] of Object.entries(SAVED_BY_V1)) localStorage.setItem(k, JSON.stringify(v))
  ;(window as unknown as { api: unknown }).api = {
    auth: { identity: async () => ({ ok: true, identity: { login: 'riley', name: 'Riley', avatarUrl: '' } }) },
    git: { reviewRequestCount: async () => ({ ok: true, count: 2 }) },
    server: { ask: async () => ({ ok: false, reason: 'not_connected', error: '' }), listen: async () => {}, onLive: () => () => {} },
    app: { waitingPage: async () => null, onPageWaiting: () => () => {} },
    diagnostics: { log: () => {} },
  }
})
afterEach(() => { cleanup() })

describe('coming from version 1', () => {
  it('shows the systems saved there and changes nothing that was saved', async () => {
    const before = saved()
    render(
      <MemoryRouter>
        <Routes><Route element={<AppLayout />}><Route path="/" element={<p>Page</p>} /></Route></Routes>
      </MemoryRouter>,
    )
    const nav = within(screen.getByRole('navigation', { name: 'Main' }))
    expect(nav.getAllByRole('link').map(l => l.getAttribute('href'))).toEqual(['/', '/planning', '/map', '/inbox', '/work', '/system/demo', '/settings'])
    expect(await nav.findByLabelText('2 waiting on you')).toBeTruthy()
    expect(screen.getByText('Page')).toBeTruthy()
    expect(saved()).toEqual(before)
  })
})

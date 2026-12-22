import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AppLayout from '../AppLayout'
import { setNewLook } from '../../utils/newLook'

// Saved exactly as version 1 saves it. The new look must find all of it without a conversion step.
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
    diagnostics: { log: () => {} },
  }
})
afterEach(() => { cleanup(); setNewLook(false) })

describe('switching to the new look', () => {
  it('is off until turned on, keeps everything saved, and can be turned off again', async () => {
    const before = saved()
    render(
      <MemoryRouter>
        <Routes><Route element={<AppLayout />}><Route path="/" element={<p>Page</p>} /></Route></Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('link', { name: /Dashboard/ })).toBeTruthy()

    act(() => setNewLook(true))
    const nav = within(screen.getByRole('navigation', { name: 'Main' }))
    expect(nav.getAllByRole('link').map(l => l.getAttribute('href'))).toEqual(['/', '/map', '/inbox', '/people', '/work', '/system/demo', '/settings'])
    expect(await nav.findByLabelText('2 waiting on you')).toBeTruthy()
    expect(screen.getByText('Page')).toBeTruthy()
    expect(document.documentElement.hasAttribute('data-new-look')).toBe(true)

    act(() => setNewLook(false))
    expect(screen.getByRole('link', { name: /Dashboard/ })).toBeTruthy()
    expect(document.documentElement.hasAttribute('data-new-look')).toBe(false)
    expect(saved()).toEqual(before)
  })
})

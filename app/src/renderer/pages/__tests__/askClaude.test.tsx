import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import type { Chat, ChatMessage, ChatProposal } from '../../../shared/api/ask'
import AskClaude from '../../ask/AskClaude'
import AskClaudeButton from '../../ask/AskClaudeButton'
import { ToastProvider } from '../../components/Toast'
import { forgetEverySystem } from '../../hooks/useEverySystem'
import { forgetServer } from '../../hooks/useServer'
import NewDraftButton from '../../system/NewDraftButton'
import { getDraft } from '../../utils/draftStore'
import { rememberedDraft } from '../../utils/openVersion'
import { saveSystems } from '../../utils/systemStore'
import { createFakeApi, ROOT } from './fakeApi'
import { createFakeServer } from './fakeServer'

const FLOUR = 'readmes/guide.md'
const said = (more: Partial<ChatMessage>): ChatMessage => ({ id: 'm', by: 'claude', at: new Date().toISOString(), text: '', sources: [], bars: [], proposals: [], error: null, ...more })
const chat = (messages: ChatMessage[], more: Partial<Chat> = {}): Chat => ({ id: 'c1', title: 'Late orders', at: new Date().toISOString(), working: false, doing: null, messages, ...more })
const question = said({ id: 'q', by: 'person', text: 'Why are orders late?' })
const proposal = (files: ChatProposal['files']): ChatProposal => ({ id: 'p', system: 'orders', title: 'Start earlier', why: 'The oven is slow on Mondays.', files })

let fake: ReturnType<typeof createFakeApi>
let server: ReturnType<typeof createFakeServer>
const Here = () => { const at = useLocation(); return <output>{at.pathname + at.search}</output> }

function open(more = <AskClaudeButton name="Order desk" about={{ system: 'orders', subSystem: 'order-desk' }} />) {
  render(
    <ToastProvider><MemoryRouter><Here />{more}<AskClaude /><Routes><Route path="*" element={null} /></Routes></MemoryRouter></ToastProvider>,
  )
}
const panel = () => within(screen.getByRole('dialog', { name: 'Ask Claude' }))
const ask = async (text = 'Why are orders late?') => {
  await userEvent.click(await screen.findByRole('button', { name: 'Ask Claude' }))
  await userEvent.type(panel().getByRole('textbox'), `${text}{Enter}`)
}

beforeEach(() => {
  localStorage.clear()
  forgetEverySystem()
  forgetServer()
  Element.prototype.scrollIntoView = vi.fn()
  saveSystems([{ id: 'demo', name: 'Demo System', folderPath: ROOT, icon: 'book', gradient: '' }])
  fake = createFakeApi()
  server = createFakeServer()
  server.does.chats = () => ({ items: [] })
  const read = fake.api.system.read.getMockImplementation()!
  fake.api.system.read.mockImplementation(async folder => ({ ...await read(folder), id: 'orders' }))
  ;(window as unknown as { api: unknown }).api = { ...fake.api, server: { ask: server.ask } }
})
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('Ask Claude', () => {
  it('isn’t offered while the company has no server', async () => {
    server.fail('not_connected')
    open()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Ask Claude' })).toBeNull())
  })

  it('sends what the page is about, then shows the answer with its numbers and sources', async () => {
    const start = vi.fn(() => chat([question], { working: true, doing: 'Reading 3 files' }))
    server.does.askClaude = start
    server.does.chat = () => chat([question, said({
      text: 'The oven was **down**.', bars: [{ title: 'Late orders', unit: 'number', rows: [{ name: 'Monday', value: 8 }, { name: 'Tuesday', value: 2 }] }],
      sources: [{ kind: 'file', system: 'orders', path: FLOUR, name: 'Guide' }, { kind: 'run', run: 'run-week', name: 'Weekly check' }, { kind: 'file', system: 'closed', path: 'a.md', name: 'Another system' }],
    })])
    open()
    await ask()
    expect(start).toHaveBeenCalledWith(null, { question: 'Why are orders late?', about: { system: 'orders', subSystem: 'order-desk' } })
    expect((await panel().findByText('down')).tagName).toBe('STRONG')
    expect(panel().getByText('8')).toBeTruthy()
    const sources = within(panel().getByRole('group', { name: 'Sources' }))
    await waitFor(() => expect(sources.getAllByRole('link').map(l => l.getAttribute('href'))).toEqual([`/system/demo?open=${encodeURIComponent(FLOUR)}`, '/operations/runs/run-week']))
    expect(sources.getByText('3 · Another system')).toBeTruthy()
  })

  it('links a source to the system or the page it came from', async () => {
    server.does.askClaude = () => chat([question], { working: true })
    server.does.chat = () => chat([question, said({ text: 'Two ovens.', sources: [
      { kind: 'system', system: 'orders', name: 'Orders' }, { kind: 'page', page: 'scorecard', name: 'Scorecard' },
      { kind: 'page', page: 'costs', name: 'Cost and usage' }, { kind: 'page', page: 'action-log', name: 'Action log' },
    ] })])
    open()
    await ask()
    const sources = within(await panel().findByRole('group', { name: 'Sources' }))
    await waitFor(() => expect(sources.getAllByRole('link').map(l => l.getAttribute('href'))).toEqual(['/system/demo', '/scorecard', '/operations/cost', '/operations/log']))
  })

  it('keeps the question when it couldn’t be sent', async () => {
    open()
    await screen.findByRole('button', { name: 'Ask Claude' })
    server.fail('offline')
    await ask()
    expect((await panel().findByRole('alert')).textContent).toMatch(/can’t reach/)
    expect(panel().getByRole<HTMLTextAreaElement>('textbox').value).toBe('Why are orders late?')
  })

  it('shows what Claude suggests, and never makes the change itself', async () => {
    const user = userEvent.setup()
    server.does.askClaude = () => chat([question, said({ text: 'Start at 4.', proposals: [proposal([{ path: FLOUR, before: '# Guide\n', after: '# Guide\nStart at 4.\n' }, { path: 'work/oven.md', before: null, after: 'Heat it first.\n' }])] })])
    open()
    await ask()
    const suggestion = within(await panel().findByRole('region', { name: 'Start earlier' }))
    await waitFor(() => expect(suggestion.getByRole('link').getAttribute('href')).toBe(`/system/demo?open=${encodeURIComponent(FLOUR)}`))
    const copied = vi.spyOn(navigator.clipboard, 'writeText')
    await user.click(suggestion.getByRole('button', { name: 'Copy for Claude' }))
    await waitFor(() => expect(copied.mock.calls[0]?.[0]).toMatch(/Start a new draft for it[\s\S]*New file work\/oven\.md[\s\S]*Heat it first\./))
    expect(fake.api.drafts.create).not.toHaveBeenCalled()
  })
})

it('starts a draft from a name, and opens it', async () => {
  const system = { id: 'demo', name: 'Demo System', folder: ROOT } as Parameters<typeof NewDraftButton>[0]['systems'][number]
  open(<NewDraftButton systems={[system]} />)
  await userEvent.click(screen.getByRole('button', { name: '+ New draft' }))
  await userEvent.type(screen.getByLabelText('What are you changing?'), 'Opening hours{Enter}')
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('/system/demo'))
  expect([rememberedDraft('demo'), getDraft('demo', 'draft/opening-hours')?.title]).toEqual(['draft/opening-hours', 'Opening hours'])
})

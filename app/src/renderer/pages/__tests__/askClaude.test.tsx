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
import { useFindCloudWork } from '../../start/useFindCloudWork'
import NewDraftButton from '../../system/NewDraftButton'
import { cloudWork, titleFrom } from '../../utils/cloudWork'
import { getDraft } from '../../utils/draftStore'
import { rememberedDraft } from '../../utils/openVersion'
import { saveSystems } from '../../utils/systemStore'
import Work from '../Work'
import { createFakeApi, folderOf, ROOT } from './fakeApi'
import { createFakeServer } from './fakeServer'

const FLOUR = 'readmes/guide.md'
const said = (more: Partial<ChatMessage>): ChatMessage => ({ id: 'm', by: 'claude', at: new Date().toISOString(), text: '', sources: [], bars: [], proposals: [], error: null, ...more })
const chat = (messages: ChatMessage[], more: Partial<Chat> = {}): Chat => ({ id: 'c1', title: 'Late orders', at: new Date().toISOString(), working: false, doing: null, messages, ...more })
const question = said({ id: 'q', by: 'person', text: 'Why are orders late?' })
const proposal = (files: ChatProposal['files']): ChatProposal => ({ id: 'p', system: 'orders', title: 'Start earlier', why: 'The oven is slow on Mondays.', files })

let fake: ReturnType<typeof createFakeApi>
let server: ReturnType<typeof createFakeServer>
const Here = () => { const at = useLocation(); return <output>{at.pathname + at.search}</output> }
const Finder = () => { useFindCloudWork(); return null }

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

  it('opens a suggestion as a new draft, and leaves the Live Version alone', async () => {
    server.does.askClaude = () => chat([question, said({ text: 'Start at 4.', proposals: [proposal([{ path: FLOUR, before: '# Guide\n', after: '# Guide\nStart at 4.\n' }, { path: 'work/oven.md', before: null, after: 'Heat it first.\n' }])] })])
    open()
    await ask()
    await userEvent.click(await panel().findByRole('button', { name: 'Open it as a draft' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(`/system/demo?open=${encodeURIComponent(FLOUR)}`))
    expect(fake.world.branches['draft/start-earlier']).toMatchObject({ [FLOUR]: '# Guide\nStart at 4.\n', 'work/oven.md': 'Heat it first.\n' })
    expect(fake.world.branches.main[FLOUR]).toBe('# Guide\n')
    expect([rememberedDraft('demo'), getDraft('demo', 'draft/start-earlier')?.title]).toEqual(['draft/start-earlier', 'Start earlier'])
    expect(screen.queryByRole('dialog', { name: 'Ask Claude' })).toBeNull()
  })

  it('takes the draft away again when a file changed since Claude read it', async () => {
    fake.api.fs.writeFile.mockImplementation((async () => ({ ok: false, changed: 'Newer' })) as never)
    server.does.askClaude = () => chat([question, said({ proposals: [proposal([{ path: FLOUR, before: 'Older', after: 'x' }])] })])
    open()
    await ask()
    await userEvent.click(await panel().findByRole('button', { name: 'Open it as a draft' }))
    expect(await screen.findByText(/changed after Claude read it/)).toBeTruthy()
    expect(Object.keys(fake.world.branches)).toEqual(['main'])
  })

  it.each(['../other/a.md', '/etc/hosts', '.git/config', 'a/.GIT/hooks/x', '.claude/settings.json', '.github/workflows/run.yml'])('never writes %s', async path => {
    server.does.askClaude = () => chat([question, said({ proposals: [proposal([{ path, before: null, after: 'x' }])] })])
    open()
    await ask()
    await userEvent.click(await panel().findByRole('button', { name: 'Open it as a draft' }))
    expect(await screen.findByText(/only a person may change/)).toBeTruthy()
    expect(fake.api.drafts.create).not.toHaveBeenCalled()
  })
})

describe('starting a change', () => {
  const system = { id: 'demo', name: 'Demo System', folder: ROOT } as Parameters<typeof NewDraftButton>[0]['systems'][number]
  const start = async () => {
    open(<><NewDraftButton systems={[system]} /><Finder /><Work /></>)
    await userEvent.click(screen.getAllByRole('button', { name: '+ New draft' })[0])
  }

  it('asks Claude in the cloud, waits, and brings the work back as a draft', async () => {
    await start()
    await userEvent.type(screen.getByLabelText('What should change?'), 'Say we open at 8.')
    await userEvent.click(screen.getByRole('button', { name: 'Open in Claude' }))
    expect(fake.api.claude.startInCloud).toHaveBeenCalledWith(ROOT, 'Say we open at 8.', undefined)
    const waiting = await screen.findByText('Claude is working on these')
    expect(waiting).toBeTruthy()
    expect(cloudWork()).toMatchObject([{ id: 'abc123abc123', systemId: 'demo', title: 'Say we open at 8' }])

    fake.api.drafts.findCloudWork.mockResolvedValue({ ok: true, found: [{ id: 'abc123abc123', branch: 'claude/hours', folder: '/demo/drafts/hours' }] })
    window.dispatchEvent(new Event('focus'))
    await userEvent.click(await screen.findByRole('button', { name: 'Open it' }))
    expect(screen.getAllByRole('status').some(s => s.textContent === '/system/demo')).toBe(true)
    expect([rememberedDraft('demo'), getDraft('demo', 'claude/hours')?.title]).toEqual(['claude/hours', 'Say we open at 8'])
    expect(screen.queryByText('Claude is working on these')).toBeNull()
  })

  it('stops waiting when asked', async () => {
    await start()
    await userEvent.type(screen.getByLabelText('What should change?'), 'Shorter steps')
    await userEvent.click(screen.getByRole('button', { name: 'Open in Claude' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Stop waiting' }))
    expect(cloudWork()).toEqual([])
  })

  it('can use the Claude app on this computer instead, in a draft made for it', async () => {
    await start()
    await userEvent.type(screen.getByLabelText('What should change?'), 'Shorter steps')
    await userEvent.click(screen.getByRole('button', { name: 'Use my computer instead' }))
    await waitFor(() => expect(fake.api.claude.open).toHaveBeenCalledWith(folderOf('draft/shorter-steps'), 'desktop', 'Shorter steps'))
    expect(cloudWork()).toEqual([])
  })

  it('names a draft after a long request without cutting a word', () => {
    expect(titleFrom('Rewrite the opening checklist so that a new person can follow it alone.\nMore')).toBe('Rewrite the opening checklist so that a new')
  })
})

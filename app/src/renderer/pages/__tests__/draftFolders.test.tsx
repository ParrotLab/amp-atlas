import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import SystemOverview from '../SystemOverview'
import { ToastProvider } from '../../components/Toast'
import { getDraft, registerDraft } from '../../utils/draftStore'
import { setNewLook } from '../../utils/newLook'
import { rememberDraft, rememberedDraft } from '../../utils/openVersion'
import { saveSystems } from '../../utils/systemStore'
import { createFakeApi, folderOf, ROOT } from './fakeApi'

// In the new look every draft has a folder of its own, so the screen moves between folders.
vi.mock('../../components/FileViewer', () => ({
  default: (p: { filePath?: string; readOnly?: boolean; body: string; onBodyChange: (s: string) => void }) => (
    <section aria-label="Open file" data-path={p.filePath ?? ''}>
      <textarea aria-label="Text" value={p.body} readOnly={p.readOnly} onChange={e => p.onBodyChange(e.target.value)} />
    </section>
  ),
}))

const DRAFT = 'draft/spring-update'
const OTHER = 'draft/other-idea'
let fake: ReturnType<typeof createFakeApi>

function open(options: Parameters<typeof createFakeApi>[0] = {}, setup?: (f: typeof fake) => void) {
  fake = createFakeApi(options)
  setup?.(fake)
  ;(window as unknown as { api: unknown }).api = fake.api
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/system/demo']}>
        <Routes><Route path="/system/:systemId" element={<SystemOverview />} /></Routes>
      </MemoryRouter>
    </ToastProvider>,
  )
}
const showing = (path: string) => waitFor(() => expect(screen.getByLabelText('Open file').getAttribute('data-path')).toBe(path))
const onVersion = (label: string) => waitFor(() => expect(document.querySelector('.branch-label')?.textContent).toBe(label))
const dialog = () => within(document.querySelector<HTMLElement>('.modal')!)
const text = () => screen.getByLabelText('Text') as HTMLTextAreaElement
const edit = async (branch: string, value: string) => {
  await waitFor(() => expect(text().value).not.toBe(''))
  await new Promise(r => setTimeout(r, 20))
  fireEvent.change(text(), { target: { value } })
  await waitFor(() => expect(fake.world.branches[branch]['README.md']).toContain(value.trim()), { timeout: 2000 })
  fake.world.touch(`${folderOf(branch)}/README.md`)
  await screen.findByText(/1 unsaved edit/)
}
const menu = async () => {
  await userEvent.click(document.querySelector<HTMLElement>('.status-branch-btn')!)
  return within(document.querySelector<HTMLElement>('.status-dropdown')!)
}
const switchTo = async (label: string) => userEvent.click((await menu()).getByText(label))
const twoDrafts = () => {
  registerDraft('demo', DRAFT, 'Spring Update')
  registerDraft('demo', OTHER, 'Other Idea')
}

beforeEach(() => {
  localStorage.clear()
  setNewLook(true)
  Element.prototype.scrollIntoView = vi.fn()
  saveSystems([{ id: 'demo', name: 'Demo System', folderPath: ROOT, icon: 'D', gradient: '' }])
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('drafts in folders of their own', () => {
  it('opens a new draft in its own folder with the same files open', async () => {
    open()
    await showing(`${ROOT}/README.md`)
    await waitFor(() => expect(document.querySelector('.tree-item')).toBeTruthy())
    const guide = [...document.querySelectorAll<HTMLElement>('.tree-item')].find(i => i.textContent?.includes('guide'))!
    await userEvent.click(guide)
    await showing(`${ROOT}/readmes/guide.md`)
    await userEvent.click((await menu()).getByText(/new draft/i))
    await userEvent.type(dialog().getByPlaceholderText(/content updates/), 'Spring Update')
    await userEvent.click(dialog().getByRole('button', { name: 'Create Draft' }))
    await showing(`${folderOf(DRAFT)}/readmes/guide.md`)
    await onVersion('Draft: Spring Update')
    expect(text().readOnly).toBe(false)
    expect(document.querySelectorAll('.tab-name')).toHaveLength(2)
    expect(fake.world.current).toBe('main')
    expect(fake.api.git.createDraft).not.toHaveBeenCalled()
  })

  it('switches without asking, because unsaved edits stay with their draft', async () => {
    twoDrafts()
    rememberDraft('demo', DRAFT)
    open({ branches: [DRAFT, OTHER] }, f => { f.world.folders.add(DRAFT) })
    await showing(`${folderOf(DRAFT)}/README.md`)
    await edit(DRAFT, '# Half done\n')
    await switchTo('Draft: Other Idea')
    await showing(`${folderOf(OTHER)}/README.md`)
    await onVersion('Draft: Other Idea')
    await waitFor(() => expect(text().value).toContain('Demo System'))
    await switchTo('Draft: Spring Update')
    await onVersion('Draft: Spring Update')
    await waitFor(() => expect(text().value).toContain('Half done'))
    expect(document.querySelector('.modal')).toBeNull()
    expect(fake.api.git.save).not.toHaveBeenCalled()
    expect(fake.api.git.discard).not.toHaveBeenCalled()
  })

  it('keeps words typed just before switching', async () => {
    twoDrafts()
    rememberDraft('demo', DRAFT)
    open({ branches: [DRAFT, OTHER] }, f => { f.world.folders.add(DRAFT) })
    await showing(`${folderOf(DRAFT)}/README.md`)
    await onVersion('Draft: Spring Update')
    await waitFor(() => expect(text().value).not.toBe(''))
    await new Promise(r => setTimeout(r, 20))
    const other = (await menu()).getByText('Draft: Other Idea')
    fireEvent.change(text(), { target: { value: '# Last words\n' } })
    fireEvent.click(other)
    await onVersion('Draft: Other Idea')
    expect(fake.world.branches[DRAFT]['README.md']).toContain('Last words')
    expect(fake.world.branches[OTHER]['README.md']).toContain('Demo System')
  })

  it('comes back to the draft that was open last time', async () => {
    rememberDraft('demo', DRAFT)
    open({ branches: [DRAFT] }, f => { f.world.folders.add(DRAFT) })
    await showing(`${folderOf(DRAFT)}/README.md`)
    await onVersion('Draft: Spring Update')
  })

  it('shows the Live Version when that draft’s folder is gone', async () => {
    rememberDraft('demo', DRAFT)
    open({ branches: [DRAFT] })
    await showing(`${ROOT}/README.md`)
    await onVersion('Live Version')
    expect(rememberedDraft('demo')).toBeUndefined()
  })

  it('moves a draft from before out of the system’s folder when the person leaves it', async () => {
    registerDraft('demo', DRAFT, 'Spring Update')
    open({ current: DRAFT })
    await showing(`${ROOT}/README.md`)
    await onVersion('Draft: Spring Update')
    await switchTo('Live Version')
    await onVersion('Live Version')
    await switchTo('Draft: Spring Update')
    await showing(`${folderOf(DRAFT)}/README.md`)
    expect(fake.api.git.switchBranch).not.toHaveBeenCalled()
  })

  it('turns edits made on the Live Version into a draft', async () => {
    open({}, f => { f.world.files()['README.md'] = '# Edited live\n' })
    await userEvent.click(await screen.findByRole('button', { name: 'move these changes into a draft' }))
    await userEvent.type(dialog().getByPlaceholderText(/content updates/), 'Rescue')
    await userEvent.click(dialog().getByRole('button', { name: 'Move into a draft' }))
    await onVersion('Draft: Rescue')
    await waitFor(() => expect(text().value).toContain('Edited live'))
    expect(fake.world.branches.main['README.md']).toContain('Demo System')
  })

  it('stays on the draft, with its files open, when a switch fails', async () => {
    twoDrafts()
    rememberDraft('demo', DRAFT)
    open({ branches: [DRAFT, OTHER] }, f => {
      f.world.folders.add(DRAFT)
      f.api.drafts.open.mockResolvedValue({ ok: false, error: 'folder is busy' })
    })
    await showing(`${folderOf(DRAFT)}/README.md`)
    await onVersion('Draft: Spring Update')
    await switchTo('Draft: Other Idea')
    await screen.findByText(/Couldn’t open that version. folder is busy/)
    await showing(`${folderOf(DRAFT)}/README.md`)
  })
})

describe('cleaning up', () => {
  const published = (f: typeof fake) => { f.world.folders.add(DRAFT); f.world.merged = DRAFT }

  it('goes back to an updated Live Version and removes a published draft', async () => {
    registerDraft('demo', DRAFT, 'Spring Update')
    rememberDraft('demo', DRAFT)
    open({ branches: [DRAFT] }, published)
    await userEvent.click(await screen.findByText(/Go to the Live Version/))
    await showing(`${ROOT}/README.md`)
    await onVersion('Live Version')
    expect(fake.api.git.deleteBranch).toHaveBeenCalledWith(ROOT, DRAFT)
    expect(fake.api.git.refreshMain).toHaveBeenLastCalledWith(ROOT)
    await waitFor(() => expect(getDraft('demo', DRAFT)).toBeUndefined())
  })

  it('keeps a published draft in the list when it still has unsaved edits', async () => {
    registerDraft('demo', DRAFT, 'Spring Update')
    rememberDraft('demo', DRAFT)
    open({ branches: [DRAFT] }, f => {
      published(f)
      f.api.git.deleteBranch.mockResolvedValue({ ok: false, unsaved: true, error: 'Atlas kept it.' })
    })
    await userEvent.click(await screen.findByText(/Go to the Live Version/))
    await screen.findByText('Atlas kept it.')
    expect(getDraft('demo', DRAFT)?.state).toBe('active')
  })

  it('puts an archived draft’s folder away', async () => {
    registerDraft('demo', DRAFT, 'Spring Update')
    open({ branches: [DRAFT] }, f => { f.world.folders.add(DRAFT) })
    await onVersion('Live Version')
    await userEvent.click(document.querySelector<HTMLElement>('.status-branch-btn')!)
    await userEvent.click(screen.getByRole('button', { name: 'Archive this draft' }))
    await userEvent.click(dialog().getByRole('button', { name: 'Archive' }))
    await screen.findByText(/^Archived/)
    expect(fake.api.drafts.putAway).toHaveBeenCalledWith(ROOT, DRAFT)
    expect(fake.api.git.deleteBranch).not.toHaveBeenCalled()
  })
})

it('finds a draft that has its own folder from the old look too', async () => {
  setNewLook(false)
  registerDraft('demo', DRAFT, 'Spring Update')
  open({ branches: [DRAFT] }, f => { f.world.folders.add(DRAFT) })
  await showing(`${ROOT}/README.md`)
  await switchTo('Draft: Spring Update')
  await showing(`${folderOf(DRAFT)}/README.md`)
  expect(fake.api.git.switchBranch).not.toHaveBeenCalled()
})

describe('working with Claude on a draft', () => {
  const withClaude = async (item: RegExp) => {
    await userEvent.click(await screen.findByRole('button', { name: /Work with Claude/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: item }))
  }
  const openDraft = async (setup?: (f: typeof fake) => void) => {
    twoDrafts()
    rememberDraft('demo', DRAFT)
    open({ branches: [DRAFT] }, f => { f.world.folders.add(DRAFT); setup?.(f) })
    await showing(`${folderOf(DRAFT)}/README.md`)
    await onVersion('Draft: Spring Update')
  }

  it('opens the draft’s own folder, with what was just typed', async () => {
    await openDraft()
    await waitFor(() => expect(text().value).not.toBe(''))
    await new Promise(r => setTimeout(r, 20))
    fireEvent.change(text(), { target: { value: '# Just typed\n' } })
    await withClaude(/Claude app/)
    await waitFor(() => expect(fake.api.claude.open).toHaveBeenCalledWith(folderOf(DRAFT), 'desktop', 'Help me change README.md: '))
    expect(fake.world.branches[DRAFT]['README.md']).toContain('Just typed')
  })

  it('says what to do when Claude isn’t there', async () => {
    await openDraft(f => { f.api.claude.open.mockResolvedValue({ ok: false, missing: true }) })
    await withClaude(/Claude app/)
    expect(await screen.findByRole('button', { name: 'Get Claude' })).toBeTruthy()
    await withClaude(/Claude Code/)
    await screen.findByText(/Open it once, send it a message/)
  })

  it('is not offered on the Live Version', async () => {
    open()
    await onVersion('Live Version')
    expect(screen.queryByRole('button', { name: /Work with Claude/ })).toBeNull()
  })
})

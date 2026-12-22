import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import SystemOverview from '../SystemOverview'
import { ToastProvider } from '../../components/Toast'
import { registerDraft, getDraft } from '../../utils/draftStore'
import { getStoredTabs, setStoredTabs } from '../../utils/tabStore'
import { getSystem, saveSystems } from '../../utils/systemStore'
import { createFakeApi, ROOT } from './fakeApi'

// The rich text editor has its own tests. Here it is a plain box, so these tests are about the
// screen around it: which file is open, whether it can be edited, and what happens to the draft.
vi.mock('../../components/FileViewer', () => ({
  default: (p: {
    filePath?: string; readOnly?: boolean; body: string; focusMode?: boolean; externalPrompt?: boolean
    onBodyChange: (s: string) => void; onRenameTitle: (s: string) => void
    onToggleFocus: () => void; onReloadExternal: () => void
  }) => (
    <section aria-label="Open file" data-path={p.filePath ?? ''}>
      <textarea aria-label="Text" value={p.body} readOnly={p.readOnly} onChange={e => p.onBodyChange(e.target.value)} />
      <button onClick={() => p.onRenameTitle('Renamed')}>Rename title</button>
      <button onClick={p.onToggleFocus}>Focus</button>
      {p.externalPrompt && <button onClick={p.onReloadExternal}>Reload from disk</button>}
    </section>
  ),
}))

const DRAFT = 'draft/spring-update'
const OTHER = 'draft/other-idea'
type Fake = ReturnType<typeof createFakeApi>

let fake: Fake

function open(options: Parameters<typeof createFakeApi>[0] = {}, setup?: (f: Fake) => void) {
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
  return fake
}

const at = (rel: string) => `${ROOT}/${rel}`
const openPath = () => screen.getByLabelText('Open file').getAttribute('data-path')
const text = () => screen.getByLabelText('Text') as HTMLTextAreaElement
const tabNames = () => [...document.querySelectorAll('.tab-name')].map(t => t.textContent)
const treeItem = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('.tree-item')].find(i => i.querySelector('.tree-item-name')?.textContent === name)!
const dialog = () => within(document.querySelector<HTMLElement>('.modal')!)
const showing = (rel: string) => waitFor(() => expect(openPath()).toBe(at(rel)))
const onVersion = (label: string) => waitFor(() => expect(document.querySelector('.branch-label')?.textContent).toBe(label))

const openFromTree = async (name: string) => {
  await waitFor(() => expect(treeItem(name)).toBeTruthy())
  await userEvent.click(treeItem(name))
}
const treeMenu = async (name: string, action: string) => {
  await waitFor(() => expect(treeItem(name)).toBeTruthy())
  fireEvent.contextMenu(treeItem(name))
  await userEvent.click(screen.getByRole('button', { name: action }))
}
/** Type into the open file and wait for autosave to reach the disk and the draft bar. */
const edit = async (value: string) => {
  // The document ignores typing until its first read has settled.
  await waitFor(() => expect(text().value).not.toBe(''))
  await new Promise(r => setTimeout(r, 20))
  fireEvent.change(text(), { target: { value } })
  await waitFor(() => expect(fake.api.fs.writeFile).toHaveBeenCalled(), { timeout: 2000 })
  fake.world.touch(openPath()!.slice(ROOT.length + 1))
  await screen.findByText(/1 unsaved edit/)
}
const switchTo = async (label: string) => {
  await userEvent.click(document.querySelector<HTMLElement>('.status-branch-btn')!)
  await userEvent.click(within(document.querySelector<HTMLElement>('.status-dropdown')!).getByText(label))
}
const moreActions = async (label: string) => {
  const caret = screen.getByRole('button', { name: 'More actions' }) as HTMLButtonElement
  await waitFor(() => expect(caret.disabled).toBe(false))
  await userEvent.click(caret)
  await userEvent.click(within(document.querySelector<HTMLElement>('.split-btn-menu')!).getByText(label))
}

beforeEach(() => {
  localStorage.clear()
  Element.prototype.scrollIntoView = vi.fn()
  saveSystems([{ id: 'demo', name: 'Demo System', folderPath: ROOT, icon: 'D', gradient: '' }])
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('opening a system', () => {
  it('asks for a folder when none is connected, then opens it', async () => {
    saveSystems([{ id: 'demo', name: 'Demo System', folderPath: '', icon: 'D', gradient: '' }])
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Select Folder' }))
    await showing('README.md')
    expect(getSystem('demo')?.folderPath).toBe(ROOT)
  })

  it('opens the README, read only, on the Live Version', async () => {
    open()
    await showing('README.md')
    await onVersion('Live Version')
    await waitFor(() => expect(text().value).toContain('Demo System'))
    expect(text().readOnly).toBe(true)
    expect(screen.queryByRole('button', { name: 'More actions' })).toBeNull()
  })

  it('brings back the tabs from last time, leaving out files that are gone', async () => {
    setStoredTabs('demo', 'main', {
      tabs: [
        { path: at('readmes/guide.md'), name: 'guide.md' },
        { path: at('readmes/deleted.md'), name: 'deleted.md' },
        { path: '/another/system/README.md', name: 'README.md' },
        { path: at('readmes/tips.md'), name: 'tips.md' },
      ],
      active: at('readmes/tips.md'),
    })
    open()
    await showing('readmes/tips.md')
    expect(tabNames()).toEqual(['guide', 'tips'])
  })

  it('treats a draft it has not seen before as a draft and stays on it', async () => {
    open({ current: OTHER })
    await onVersion('Draft: Other Idea')
    await waitFor(() => expect(getDraft('demo', OTHER)?.state).toBe('active'))
    expect(fake.api.git.switchBranch).not.toHaveBeenCalled()
  })
})

describe('tabs', () => {
  it('opens each file once, remembers them, and picks a neighbor when one closes', async () => {
    open()
    await showing('README.md')
    await openFromTree('guide')
    await openFromTree('tips')
    await openFromTree('guide')
    expect(tabNames()).toEqual(['README', 'guide', 'tips'])
    await showing('readmes/guide.md')
    await waitFor(() => expect(getStoredTabs('demo', 'main')?.tabs).toHaveLength(3))

    await userEvent.click(screen.getByRole('button', { name: 'Close guide' }))
    await showing('readmes/tips.md')
    await userEvent.click(screen.getByRole('button', { name: 'Close README' }))
    expect(openPath()).toBe(at('readmes/tips.md'))
    await userEvent.click(screen.getByRole('button', { name: 'Close tips' }))
    expect(openPath()).toBe('')
  })

  it('closes the tab when the open file disappears from the folder', async () => {
    open()
    await showing('README.md')
    await openFromTree('guide')
    await showing('readmes/guide.md')
    delete fake.world.files()['readmes/guide.md']
    fake.world.touch('readmes/guide.md')
    await screen.findByText('This file was removed.')
    await showing('README.md')
  })

  it('shows an edit made outside Atlas', async () => {
    open()
    await waitFor(() => expect(text().value).toContain('Demo System'))
    fake.world.files()['README.md'] = '# Changed elsewhere\n'
    fake.world.touch('README.md')
    await waitFor(() => expect(text().value).toContain('Changed elsewhere'))
  })
})

describe('editing a draft', () => {
  it('writes to disk, marks the tab, and saves', async () => {
    open({ current: DRAFT })
    await showing('README.md')
    await edit('# New words\n')
    expect(fake.world.files()['README.md']).toContain('New words')
    expect(document.querySelector('.tab-dirty.modified')).toBeTruthy()

    fireEvent.keyDown(window, { key: 's', metaKey: true })
    await screen.findByText(/all changes saved/)
    expect(fake.api.git.save).toHaveBeenCalledTimes(1)
  })

  it('puts the file back after confirming a discard', async () => {
    open({ current: DRAFT })
    await showing('README.md')
    await edit('# Oops\n')
    await moreActions('Discard changes')
    expect(fake.api.git.discard).not.toHaveBeenCalled()
    await userEvent.click(dialog().getByRole('button', { name: 'Discard changes' }))
    await waitFor(() => expect(text().value).toContain('Demo System'))
    expect(fake.world.files()['README.md']).toContain('Demo System')
  })
})

describe('moving between versions', () => {
  it('creates a draft and keeps the open tabs', async () => {
    open()
    await showing('README.md')
    await openFromTree('guide')
    await switchTo('New Draft')
    await userEvent.type(dialog().getByPlaceholderText(/content updates/), 'Spring Update')
    await userEvent.click(dialog().getByRole('button', { name: 'Create Draft' }))
    await onVersion('Draft: Spring Update')
    expect(tabNames()).toEqual(['README', 'guide'])
    await waitFor(() => expect(text().readOnly).toBe(false))
  })

  it('gives each version its own tabs', async () => {
    registerDraft('demo', DRAFT, 'Spring Update')
    open({ branches: [DRAFT] })
    await showing('README.md')
    await openFromTree('guide')
    await showing('readmes/guide.md')
    await switchTo('Draft: Spring Update')
    await onVersion('Draft: Spring Update')
    await waitFor(() => expect(tabNames()).toEqual(['README']))
    await switchTo('Live Version')
    await onVersion('Live Version')
    await waitFor(() => expect(tabNames()).toEqual(['README', 'guide']))
    expect(openPath()).toBe(at('readmes/guide.md'))
  })

  it.each([
    ['Save & switch', 'save', 'discard'],
    ['Discard', 'discard', 'save'],
  ] as const)('asks about unsaved edits first: %s', async (button, used, unused) => {
    open({ current: DRAFT })
    await showing('README.md')
    await edit('# Half done\n')
    await switchTo('Live Version')
    expect(fake.api.git.switchBranch).not.toHaveBeenCalled()
    await userEvent.click(dialog().getByRole('button', { name: button }))
    await onVersion('Live Version')
    expect(fake.api.git[used]).toHaveBeenCalledTimes(1)
    expect(fake.api.git[unused]).not.toHaveBeenCalled()
  })

  it('stays put when the switch is cancelled', async () => {
    open({ current: DRAFT })
    await showing('README.md')
    await edit('# Half done\n')
    await switchTo('Live Version')
    await userEvent.click(dialog().getByRole('button', { name: 'Cancel' }))
    expect(fake.api.git.switchBranch).not.toHaveBeenCalled()
    expect(fake.world.files()['README.md']).toContain('Half done')
  })

  it('says so when a switch fails', async () => {
    registerDraft('demo', DRAFT, 'Spring Update')
    open({ branches: [DRAFT] }, f => f.api.git.switchBranch.mockResolvedValue({ ok: false, error: 'folder is busy' }))
    await showing('README.md')
    await switchTo('Draft: Spring Update')
    await screen.findByText(/Couldn’t open that version. folder is busy/)
  })

  it('archives a draft without deleting it', async () => {
    registerDraft('demo', DRAFT, 'Spring Update')
    open({ branches: [DRAFT] })
    await showing('README.md')
    await userEvent.click(document.querySelector<HTMLElement>('.status-branch-btn')!)
    await userEvent.click(screen.getByRole('button', { name: 'Archive this draft' }))
    await userEvent.click(dialog().getByRole('button', { name: 'Archive' }))
    await screen.findByText(/^Archived/)
    expect(getDraft('demo', DRAFT)?.state).toBe('archived')
    expect(fake.api.git.deleteBranch).not.toHaveBeenCalled()
  })

  it('moves edits made on the Live Version into a draft', async () => {
    open({}, f => { f.world.files()['README.md'] = '# Edited live\n' })
    await userEvent.click(await screen.findByRole('button', { name: 'move these changes into a draft' }))
    await userEvent.type(dialog().getByPlaceholderText(/content updates/), 'Rescue')
    await userEvent.click(dialog().getByRole('button', { name: 'Move into a draft' }))
    await onVersion('Draft: Rescue')
    expect(fake.world.branches.main['README.md']).toContain('Demo System')
    expect(fake.world.files()['README.md']).toContain('Edited live')
  })
})

describe('files and folders', () => {
  it('keeps the Live Version read only', async () => {
    open()
    await showing('README.md')
    await userEvent.click(screen.getByRole('button', { name: 'New file' }))
    await screen.findByText('Create a draft to make changes.')
    fireEvent.contextMenu(treeItem('guide'))
    expect(screen.queryByRole('button', { name: 'Rename' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Copy path' })).toBeTruthy()
  })

  it('creates a file in the chosen folder and opens it', async () => {
    open({ current: DRAFT })
    await showing('README.md')
    await treeMenu('ideas', 'New file here')
    await userEvent.type(dialog().getByPlaceholderText('Name'), 'Big Plan')
    await userEvent.click(dialog().getByRole('button', { name: 'Create' }))
    await showing('work/ideas/Big Plan.md')
  })

  it('says why a file could not be created', async () => {
    open({ current: DRAFT })
    await showing('README.md')
    await treeMenu('ideas', 'New file here')
    await userEvent.type(dialog().getByPlaceholderText('Name'), 'one')
    await userEvent.click(dialog().getByRole('button', { name: 'Create' }))
    await screen.findByText('That name is already taken.')
    expect(openPath()).toBe(at('README.md'))
  })

  it('creates a playbook from the template', async () => {
    open({ current: DRAFT })
    await showing('README.md')
    await userEvent.click(screen.getByRole('button', { name: 'New playbook' }))
    await userEvent.type(dialog().getByPlaceholderText('Name'), 'Welcome')
    await userEvent.click(dialog().getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(openPath()).toMatch(/\.claude\/skills\/.*SKILL\.md$/))
  })

  it('renames a folder and keeps its open files open', async () => {
    open({ current: DRAFT })
    await showing('README.md')
    await openFromTree('ideas')
    await openFromTree('one')
    await showing('work/ideas/one.md')
    await treeMenu('ideas', 'Rename')
    const name = dialog().getByPlaceholderText('Name')
    await userEvent.clear(name)
    await userEvent.type(name, 'plans')
    await userEvent.click(dialog().getByRole('button', { name: 'Rename' }))
    await showing('work/plans/one.md')
    expect(tabNames()).toEqual(['README', 'one'])
  })

  it('renames the open file from its title', async () => {
    open({ current: DRAFT })
    await showing('README.md')
    await openFromTree('guide')
    await showing('readmes/guide.md')
    await userEvent.click(screen.getByRole('button', { name: 'Rename title' }))
    await showing('readmes/Renamed.md')
    expect(tabNames()).toEqual(['README', 'Renamed'])
  })

  it('moves a file and keeps its tab', async () => {
    open({ current: DRAFT })
    await showing('README.md')
    await openFromTree('guide')
    await treeMenu('guide', 'Move to…')
    await userEvent.click(await dialog().findByRole('button', { name: 'Locations' }))
    await userEvent.click(dialog().getByRole('button', { name: /Work/ }))
    await userEvent.click(dialog().getByRole('button', { name: 'Move here' }))
    await showing('work/guide.md')
  })

  it('deletes a folder only after confirming, and closes its files', async () => {
    open({ current: DRAFT })
    await showing('README.md')
    await openFromTree('ideas')
    await openFromTree('one')
    await openFromTree('two')
    await treeMenu('ideas', 'Delete')
    expect(fake.api.fs.delete).not.toHaveBeenCalled()
    await userEvent.click(dialog().getByRole('button', { name: 'Delete' }))
    await showing('README.md')
    expect(tabNames()).toEqual(['README'])
  })
})

describe('review and publishing', () => {
  const submit = async () => {
    fireEvent.keyDown(window, { key: 'Enter', metaKey: true })
    await waitFor(() => expect(document.querySelector('.modal')).toBeTruthy())
    await userEvent.click(await dialog().findByRole('button', { name: /@riley/ }))
    await userEvent.click(dialog().getByRole('button', { name: 'Submit for review' }))
  }
  const openPr = (f: Fake, over: Partial<NonNullable<Fake['world']['pr']>> = {}) => {
    f.world.unpublished.add(DRAFT)
    f.world.pr = { number: 7, title: 'Spring', body: '', state: 'OPEN', draft: false, reviewState: 'in_review', reviewers: [], ...over }
  }

  it('saves loose edits, then submits for review', async () => {
    open({ current: DRAFT })
    await showing('README.md')
    await edit('# Ready\n')
    await submit()
    await screen.findByText('Submitted for review')
    const order = (['save', 'updateFromLive', 'publish', 'createPR'] as const).map(k => fake.api.git[k].mock.invocationCallOrder[0])
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(fake.api.git.createPR).toHaveBeenCalledWith(ROOT, 'Spring Update', '', ['riley'])
    await waitFor(() => expect(document.querySelector('.status-branch-btn')?.textContent).toContain('In Review'))
  })

  it('keeps the form open and offers a retry when the push fails', async () => {
    open({ current: DRAFT }, f => { f.world.unpublished.add(DRAFT); f.api.git.publish.mockResolvedValue({ ok: false }) })
    await showing('README.md')
    await onVersion('Draft: Spring Update')
    await submit()
    await screen.findByText(/check your connection/)
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
    expect(fake.api.git.createPR).not.toHaveBeenCalled()
  })

  it('explains an overlap with the Live Version and links to it', async () => {
    open({ current: DRAFT }, f => {
      f.world.unpublished.add(DRAFT)
      f.api.git.updateFromLive.mockResolvedValue({ ok: false, files: ['README.md'] })
    })
    await showing('README.md')
    await onVersion('Draft: Spring Update')
    await submit()
    await screen.findByText('The Live Version changed while you were working')
    expect(screen.getByRole('button', { name: 'Resolve on GitHub' })).toBeTruthy()
  })

  it('adds to a review that is already open', async () => {
    open({ current: DRAFT }, f => openPr(f))
    await showing('README.md')
    await moreActions('Add to review')
    await userEvent.click(dialog().getByRole('button', { name: 'Add to review' }))
    await screen.findByText('Added to review')
    expect(fake.api.git.updatePR).toHaveBeenCalledWith(ROOT, 7, 'Spring', '', [])
    expect(fake.api.git.createPR).not.toHaveBeenCalled()
  })

  it('pulls a review back to draft', async () => {
    open({ current: DRAFT }, f => openPr(f))
    await showing('README.md')
    await moreActions('Pull back to draft')
    await screen.findByText(/Pulled back to draft/)
    expect(fake.api.git.convertPrToDraft).toHaveBeenCalledWith(ROOT, 7)
  })

  it('publishes an approved draft and returns to the Live Version', async () => {
    open({ current: DRAFT }, f => openPr(f, { reviewState: 'approved' }))
    await showing('README.md')
    await moreActions('Publish')
    await userEvent.click(dialog().getByRole('button', { name: 'Publish' }))
    await screen.findByText('Your version is now live!')
    await onVersion('Live Version')
    expect(fake.api.git.mergePR).toHaveBeenCalledWith(ROOT, 7)
    expect(fake.api.git.deleteBranch).toHaveBeenCalledWith(ROOT, DRAFT)
    expect(getDraft('demo', DRAFT)).toBeUndefined()
  })

  it('lets an admin publish their own draft, and says nobody approved it', async () => {
    open({ current: DRAFT }, f => openPr(f, { canSkipApproval: true }))
    await showing('README.md')
    await moreActions('Publish')
    expect(dialog().getByText(/Nobody has approved it yet/)).toBeTruthy()
    await userEvent.click(dialog().getByRole('button', { name: 'Publish' }))
    await screen.findByText('Your version is now live!')
    expect(fake.api.git.mergePR).toHaveBeenCalledWith(ROOT, 7)
  })

  it('offers no way to publish an unapproved draft to anyone else', async () => {
    open({ current: DRAFT }, f => openPr(f))
    await showing('README.md')
    await expect(moreActions('Publish')).rejects.toThrow()
  })

  it('points out a draft that was published elsewhere and leaves when asked', async () => {
    open({ current: DRAFT }, f => { f.world.merged = DRAFT })
    const go = await screen.findByRole('button', { name: /Go to the Live Version/ })
    expect(fake.api.git.deleteBranch).not.toHaveBeenCalled()
    await userEvent.click(go)
    await onVersion('Live Version')
    expect(fake.api.git.deleteBranch).toHaveBeenCalledWith(ROOT, DRAFT)
  })
})

describe('getting around', () => {
  it('opens file search with the keyboard', async () => {
    open()
    await showing('README.md')
    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    await screen.findByRole('dialog', { name: 'Search files' })
  })

  it('leaves focus mode with Escape', async () => {
    open()
    await showing('README.md')
    await userEvent.click(screen.getByRole('button', { name: 'Focus' }))
    expect(document.body.classList.contains('focus-mode')).toBe(true)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(document.body.classList.contains('focus-mode')).toBe(false)
  })
})

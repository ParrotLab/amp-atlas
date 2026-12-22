import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ClashFile } from '../../../shared/drafts/liveUpdate'
import { ToastProvider } from '../../components/Toast'
import { registerDraft } from '../../utils/draftStore'
import { setNewLook } from '../../utils/newLook'
import { rememberDraft } from '../../utils/openVersion'
import { saveSystems } from '../../utils/systemStore'
import SystemOverview from '../SystemOverview'
import { createFakeApi, folderOf, ROOT } from './fakeApi'

// What others publish comes into an open draft by itself. When it can't, the person chooses.
vi.mock('../../components/FileViewer', () => ({
  default: (p: { filePath?: string; readOnly?: boolean; body: string; onBodyChange: (s: string) => void }) => (
    <section aria-label="Open file" data-path={p.filePath ?? ''}>
      <textarea aria-label="Text" value={p.body} readOnly={p.readOnly} onChange={e => p.onBodyChange(e.target.value)} />
    </section>
  ),
}))

const DRAFT = 'draft/spring-update'
const FOLDER = folderOf(DRAFT)
let fake: ReturnType<typeof createFakeApi>

const clashFile = (over: Partial<ClashFile> = {}): ClashFile => ({
  path: 'readmes/guide.md', isText: true, publishedBy: 'Casey', publishedAt: new Date().toISOString(),
  before: '# Guide\n\nKeep it short and warm.\n',
  published: '# Guide\n\nKeep it brief and warm.\n',
  yours: '# Guide\n\nKeep it short and friendly.\n',
  ...over,
})
const clashing = (...files: ClashFile[]) => (f: typeof fake) => {
  f.world.update = { state: 'clash', by: ['Casey'], files: files.map(x => x.path) }
  f.world.clash = { live: 'l1', draft: 'd1', files }
}
const inReview = (f: typeof fake) => {
  f.world.pr = { number: 7, title: 'Spring', body: '', state: 'OPEN', draft: false, reviewState: 'in_review', reviewers: [] }
}

async function open(setup?: (f: typeof fake) => void) {
  fake = createFakeApi({ branches: [DRAFT] })
  fake.world.folders.add(DRAFT)
  setup?.(fake)
  ;(window as unknown as { api: unknown }).api = fake.api
  registerDraft('demo', DRAFT, 'Spring Update')
  rememberDraft('demo', DRAFT)
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/system/demo']}>
        <Routes><Route path="/system/:systemId" element={<SystemOverview />} /></Routes>
      </MemoryRouter>
    </ToastProvider>,
  )
  await waitFor(() => expect(screen.getByLabelText('Open file').getAttribute('data-path')).toContain(FOLDER))
}
const click = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))
const choose = async () => {
  await click('Choose what to keep')
  await screen.findByText('Two people changed the same part')
}
const settled = () => fake.api.drafts.settle.mock.calls[0]

beforeEach(() => {
  localStorage.clear()
  setNewLook(true)
  Element.prototype.scrollIntoView = vi.fn()
  saveSystems([{ id: 'demo', name: 'Demo System', folderPath: ROOT, icon: 'D', gradient: '' }])
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('bringing in what others published', () => {
  it('happens by itself and says whose changes came in', async () => {
    await open(f => { f.world.update = { state: 'updated', by: ['Casey', 'Sam'] } })
    await screen.findByText('Your draft now includes what Casey and Sam published.')
    expect(fake.api.drafts.bringIn).toHaveBeenLastCalledWith(FOLDER, true)
  })

  it('leaves a draft in review alone, or one GitHub could not answer about', async () => {
    await open(inReview)
    await waitFor(() => expect(document.querySelector('.status-branch-btn')?.textContent).toContain('In Review'))
    expect(fake.api.drafts.bringIn.mock.calls.every(c => c[1] === false)).toBe(true)
    cleanup()
    await open(f => f.api.git.prStatus.mockResolvedValue({ ok: true, hasPR: false, unknown: true }))
    await waitFor(() => expect(fake.api.git.prStatus).toHaveBeenCalled())
    await new Promise(r => setTimeout(r, 50))
    expect(fake.api.drafts.bringIn.mock.calls.every(c => c[1] === false)).toBe(true)
  })

  it('asks for a save when the update touches a file with unsaved edits', async () => {
    await open(f => { f.world.update = { state: 'unsaved' } })
    await screen.findByText(/newer published changes in a file you’re editing/)
    fake.world.update = { state: 'updated', by: ['Casey'] }
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: '# Mine\n' } })
    await waitFor(() => expect(fake.world.branches[DRAFT]['README.md']).toContain('Mine'), { timeout: 2000 })
    fake.world.touch(`${FOLDER}/README.md`)
    await screen.findByText('Your draft now includes what Casey published.')
    expect(screen.queryByText(/newer published changes/)).toBeNull()
  })

  it('does nothing in the old look', async () => {
    setNewLook(false)
    fake = createFakeApi({ current: DRAFT })
    clashing(clashFile())(fake)
    ;(window as unknown as { api: unknown }).api = fake.api
    render(<ToastProvider><MemoryRouter initialEntries={['/system/demo']}><Routes><Route path="/system/:systemId" element={<SystemOverview />} /></Routes></MemoryRouter></ToastProvider>)
    await screen.findByLabelText('Open file')
    await new Promise(r => setTimeout(r, 50))
    expect(fake.api.drafts.bringIn).not.toHaveBeenCalled()
  })
})

describe('choosing between two versions', () => {
  it('suggests both changes together and finishes the update', async () => {
    await open(clashing(clashFile()))
    await screen.findByText(/changed the same part you did/)
    await choose()
    expect(screen.getByText('Your draft is safe')).toBeTruthy()
    expect((screen.getByRole('radio', { name: /Both changes together/ }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText('Keep it brief and friendly.')).toBeTruthy()
    await click('Use both')
    await screen.findByText('Your draft is up to date.')
    expect(settled()).toEqual([FOLDER, { live: 'l1', draft: 'd1' }, [{ path: 'readmes/guide.md', text: '# Guide\n\nKeep it brief and friendly.\n' }]])
    await screen.findByLabelText('Open file')
    expect(screen.queryByText(/same part you did/)).toBeNull()
  })

  it('takes one side, or text the person edits', async () => {
    await open(clashing(clashFile(), clashFile({ path: 'readmes/tips.md' })))
    await choose()
    await userEvent.click(screen.getByRole('radio', { name: /Published version/ }))
    await click('Use the published version and go on')
    await screen.findByText(/2 of 2/)
    await click('Edit the text')
    fireEvent.change(screen.getByLabelText('Your text'), { target: { value: 'My own words.' } })
    await click('Back')
    expect((screen.getByRole('radio', { name: /Published version/ }) as HTMLInputElement).checked).toBe(true)
    await click('Use the published version and go on')
    await click(/^Use /)
    await waitFor(() => expect(fake.api.drafts.settle).toHaveBeenCalled())
    expect(settled()[2]).toEqual([
      { path: 'readmes/guide.md', text: '# Guide\n\nKeep it brief and warm.\n' },
      { path: 'readmes/tips.md', text: '# Guide\n\nMy own words.\n' },
    ])
  })

  it('asks about a whole file when one side deleted it', async () => {
    await open(clashing(clashFile({ published: null })))
    await choose()
    expect(screen.getByText('Casey deleted this file.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Edit the text' })).toBeNull()
    await click('Use my version')
    await waitFor(() => expect(settled()[2]).toEqual([{ path: 'readmes/guide.md', keep: 'yours' }]))
  })

  it('shows the choices again when something changed meanwhile', async () => {
    await open(clashing(clashFile()))
    await choose()
    fake.api.drafts.settle.mockResolvedValueOnce({ ok: false, changedAgain: true, error: 'It changed again.' })
    await click('Use both')
    expect((await screen.findByRole('alert')).textContent).toBe('It changed again.')
    expect(fake.api.drafts.clash).toHaveBeenCalledTimes(2)
    await click('Use both')
    await screen.findByText('Your draft is up to date.')
  })

  it('saves unsaved edits before showing the choices', async () => {
    await open(f => { clashing(clashFile())(f); f.world.branches[DRAFT]['README.md'] = '# Not saved\n' })
    await choose()
    expect(fake.api.git.save.mock.invocationCallOrder[0]).toBeLessThan(fake.api.drafts.clash.mock.invocationCallOrder[0])
  })

  it('says how to send the update when the draft is in review', async () => {
    await open(f => { clashing(clashFile())(f); inReview(f) })
    await choose()
    await click('Use both')
    await screen.findByText(/Choose “Add to review” to send the update/)
  })

  it('opens from submit, without sending anything to GitHub', async () => {
    await open(f => {
      f.world.unpublished.add(DRAFT)
      f.world.branches[DRAFT]['readmes/guide.md'] = '# Mine\n'
      f.world.clash = { live: 'l1', draft: 'd1', files: [clashFile()] }
      f.api.git.updateFromLive.mockResolvedValue({ ok: false, files: ['readmes/guide.md'] })
    })
    await waitFor(() => expect(document.querySelector('.branch-label')?.textContent).toBe('Draft: Spring Update'))
    fireEvent.keyDown(window, { key: 'Enter', metaKey: true })
    await waitFor(() => expect(document.querySelector('.modal')).toBeTruthy())
    const modal = within(document.querySelector<HTMLElement>('.modal')!)
    await waitFor(() => expect(modal.getByRole<HTMLButtonElement>('button', { name: 'Submit for review' }).disabled).toBe(false))
    await userEvent.click(modal.getByRole('button', { name: 'Submit for review' }))
    await screen.findByText('Two people changed the same part')
    expect(fake.api.git.publish).not.toHaveBeenCalled()
    await click('Use both')
    await screen.findByText('Your draft is up to date. You can submit it now.')
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import SystemOverview from '../SystemOverview'
import { ToastProvider } from '../../components/Toast'
import { registerDraft } from '../../utils/draftStore'
import { setNewLook } from '../../utils/newLook'
import { rememberDraft } from '../../utils/openVersion'
import { saveSystems } from '../../utils/systemStore'
import { createFakeApi, folderOf, ROOT } from './fakeApi'

vi.mock('../../components/FileViewer', () => ({
  default: (p: { filePath?: string }) => <section aria-label="Open file" data-path={p.filePath ?? ''} />,
}))

const DRAFT = 'draft/spring-update'
const PLAYBOOK = '.claude/skills/baking__plan-bakes-playbook/SKILL.md'
const AGENT = '.claude/agents/oven-agent.md'
let fake: ReturnType<typeof createFakeApi>

function open(inDraft: boolean) {
  fake = createFakeApi(inDraft ? { branches: [DRAFT] } : {})
  for (const files of Object.values(fake.world.branches)) Object.assign(files, {
    '.claude/skills/baking__count-loaves-playbook/SKILL.md': '---\nname: baking__count-loaves-playbook\nsub-system: baking\n---\n',
    [AGENT]: '---\nname: oven-agent\nskills:\n  - baking__count-loaves-playbook\n---\n',
  })
  if (inDraft) {
    registerDraft('demo', DRAFT, 'Spring Update')
    rememberDraft('demo', DRAFT)
    fake.world.folders.add(DRAFT)
  }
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
const dialog = () => within(document.querySelector<HTMLElement>('.modal')!)
const add = async (what: string) => {
  await userEvent.click(screen.getByRole('button', { name: 'Add something new' }))
  await userEvent.click(screen.getByRole('menuitem', { name: what }))
}
const pick = async (label: RegExp, option: string) => {
  await userEvent.click(dialog().getByRole('button', { name: label }))
  await userEvent.click(dialog().getByRole('option', { name: option }))
}

beforeEach(() => {
  localStorage.clear()
  Element.prototype.scrollIntoView = () => {}
  setNewLook(true)
  saveSystems([{ id: 'demo', name: 'Demo System', folderPath: ROOT, icon: 'book', gradient: '' }])
})
afterEach(cleanup)

describe('adding something to a system', () => {
  it('starts a draft from the Live Version, with the new playbook open in it', async () => {
    open(false)
    await showing(`${ROOT}/README.md`)
    await add('Playbook')
    expect(dialog().getByRole<HTMLButtonElement>('button', { name: 'Create draft' }).disabled).toBe(true)
    await userEvent.type(dialog().getByLabelText('Name'), 'Plan bakes')
    await pick(/^Sub-system/, 'Baking')
    await userEvent.click(dialog().getByLabelText('Autonomous'))
    await pick(/^Run by/, 'Oven agent')
    await userEvent.type(dialog().getByLabelText('What should it do?'), 'Fridays: plan bakes.')
    await userEvent.click(dialog().getByRole('checkbox'))
    await userEvent.click(dialog().getByRole('button', { name: 'Create draft' }))

    const branch = 'draft/add-plan-bakes'
    await showing(`${folderOf(branch)}/${PLAYBOOK}`)
    expect(document.querySelector('.modal')).toBeNull()
    const files = fake.world.branches[branch]
    expect(files[PLAYBOOK]).toMatch(/run-mode: autonomous[\s\S]*last-updated: \d{4}-\d\d-\d\d \(Casey\)/)
    expect(files[AGENT]).toContain('  - baking__plan-bakes-playbook\n---')
    expect(fake.world.branches.main[PLAYBOOK]).toBeUndefined()
    expect(fake.api.claude.open).toHaveBeenCalledWith(folderOf(branch), 'desktop', expect.stringContaining('Fridays: plan bakes.'))
  })

  it('adds to the draft that’s open', async () => {
    open(true)
    await showing(`${folderOf(DRAFT)}/README.md`)
    await add('Project')
    await userEvent.type(dialog().getByLabelText('Name'), 'New oven')
    await userEvent.click(dialog().getByRole('button', { name: 'Create project' }))
    await showing(`${folderOf(DRAFT)}/work/projects/new-oven/pitch.md`)
    expect(fake.api.drafts.create).not.toHaveBeenCalled()
    expect(fake.api.claude.open).not.toHaveBeenCalled()
  })

  it('won’t use a name that’s taken', async () => {
    open(true)
    await showing(`${folderOf(DRAFT)}/README.md`)
    await add('Playbook')
    await pick(/^Sub-system/, 'Baking')
    await userEvent.type(dialog().getByLabelText('Name'), 'Count loaves')
    dialog().getByRole('alert')
    expect(dialog().getByRole<HTMLButtonElement>('button', { name: 'Create playbook' }).disabled).toBe(true)
  })

  it('keeps what was typed when the draft can’t be made', async () => {
    open(false)
    await showing(`${ROOT}/README.md`)
    fake.api.drafts.create.mockResolvedValueOnce({ ok: false, error: 'Try again.' } as never)
    await add('Project')
    await userEvent.type(dialog().getByLabelText('Name'), 'New oven')
    await userEvent.click(dialog().getByRole('button', { name: 'Create draft' }))
    await screen.findByText(/Couldn’t create the draft/)
    expect(dialog().getByLabelText<HTMLInputElement>('Name').value).toBe('New oven')
  })
})

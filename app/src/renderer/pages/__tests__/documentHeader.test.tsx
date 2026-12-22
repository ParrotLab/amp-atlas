import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import SystemOverview from '../SystemOverview'
import { ToastProvider } from '../../components/Toast'
import { setNewLook } from '../../utils/newLook'
import { saveSystems } from '../../utils/systemStore'
import { setStoredTabs } from '../../utils/tabStore'
import { createFakeApi, ROOT } from './fakeApi'

vi.mock('../../components/FileViewer', () => ({
  default: (p: { header?: React.ReactNode; body: string; readOnly?: boolean; onBodyChange: (s: string) => void }) => (
    <section>{p.header}<textarea aria-label="Text" value={p.body} readOnly={p.readOnly} onChange={e => p.onBodyChange(e.target.value)} /></section>
  ),
}))

const DRAFT = 'draft/spring'
const FOLDER = '.claude/skills/desk__take-order-playbook'
const PLAYBOOK = `${FOLDER}/SKILL.md`
const SOURCE = `---
name: desk__take-order-playbook   # keep in step with the folder
description: "Takes an order."
sub-system: desk
run-mode: interactive
last-updated: 2020-01-02 (Sam)
tools: [phone, till]
---
# Take an order
`
type Fake = ReturnType<typeof createFakeApi>
let fake: Fake

function open(branch = DRAFT, source = SOURCE) {
  fake = createFakeApi({ current: branch })
  Object.assign(fake.world.branches[branch], {
    [PLAYBOOK]: source, '.claude/agents/desk-agent.md': '---\nskills: desk__take-order-playbook\n---\n', '.claude/skills/oven__bake-playbook/SKILL.md': '---\nsub-system: oven\n---\n',
  })
  fake.world.saved[branch] = { ...fake.world.branches[branch] }
  setStoredTabs('demo', branch, { tabs: [{ path: `${ROOT}/${PLAYBOOK}`, name: 'SKILL.md' }], active: `${ROOT}/${PLAYBOOK}`, root: ROOT })
  ;(window as unknown as { api: unknown }).api = fake.api
  render(
    <ToastProvider><MemoryRouter initialEntries={['/system/demo']}>
      <Routes><Route path="/system/:systemId" element={<SystemOverview />} /></Routes>
    </MemoryRouter></ToastProvider>,
  )
}
const onDisk = () => fake.world.files()[PLAYBOOK]
const chips = () => [...document.querySelectorAll('.doc-chips .at-chip')].map(c => c.textContent)
const ready = async () => {
  await screen.findByRole('heading', { name: 'Take order' })
  await waitFor(() => expect(chips().length).toBeGreaterThan(2))
  await new Promise(r => setTimeout(r, 20))
}
const now = new Date()
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} (Casey)`
const saved = (text: string) => waitFor(() => expect(onDisk()).toBe(text), { timeout: 2000 })

beforeEach(() => {
  localStorage.clear()
  setNewLook(true)
  Element.prototype.scrollIntoView = vi.fn()
  saveSystems([{ id: 'demo', name: 'Demo System', folderPath: ROOT, icon: 'D', gradient: '' }])
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); setNewLook(false) })

describe('the top of a document', () => {
  it('says what the file is in plain words', async () => {
    open()
    await ready()
    expect(chips()).toEqual(['Sub-systemDesk', 'Run modeInteractive', 'StatusNot yet graded', 'UpdatedJan 2, 2020 · Sam'])
    expect(screen.getByText('Takes an order.')).toBeTruthy()
    expect(document.querySelector('.tab-name')?.textContent).toBe('Take order')
    await userEvent.click(screen.getByRole('button', { name: 'desk-agent' }))
    await screen.findByRole('heading', { name: 'Desk agent' })
  })

  it('changes one property and the date, and nothing else in the file', async () => {
    open()
    await ready()
    await userEvent.click(screen.getByRole('button', { name: 'All properties' }))
    await userEvent.click(screen.getByRole('button', { name: 'Run mode: Interactive' }))
    await userEvent.click(screen.getByRole('option', { name: 'Autonomous' }))
    await saved(SOURCE.replace('interactive', 'autonomous').replace('2020-01-02 (Sam)', today))
    await userEvent.click(screen.getByRole('button', { name: 'Sub-system: Desk' }))
    await userEvent.click(screen.getByRole('option', { name: 'Oven' }))
    await saved(SOURCE.replace('interactive', 'autonomous').replace('2020-01-02 (Sam)', today).replace('sub-system: desk', 'sub-system: oven'))
  })

  it('saves properties typed as YAML only when they can be read', async () => {
    open()
    await ready()
    await userEvent.click(screen.getByRole('button', { name: 'All properties' }))
    await userEvent.click(screen.getByRole('button', { name: 'Edit as YAML' }))
    const box = screen.getByLabelText<HTMLTextAreaElement>('Properties as YAML')
    expect(box.value).toBe(SOURCE.split('---\n')[1].trimEnd())
    fireEvent.change(box, { target: { value: 'name: x\ndescription: Use when: busy' } })
    expect(screen.getByRole('alert').textContent).toContain('Line 2: “description” has a colon in its text.')
    await new Promise(r => setTimeout(r, 700))
    expect(onDisk()).toBe(SOURCE)
    fireEvent.change(box, { target: { value: 'name: x # mine\ndescription: "Use when: busy"' } })
    await saved('---\nname: x # mine\ndescription: "Use when: busy"\n---\n# Take an order\n')
  })

  it('keeps properties it can’t read exactly as they are, and helps fix them', async () => {
    const broken = '---\nname: desk__take-order-playbook\ndescription: Use when: busy\nsub-system: desk\n---\n# Take an order\n'
    open(DRAFT, broken)
    await screen.findByText(/properties can’t be read/)
    await waitFor(() => expect(chips()).toContain('Sub-systemDesk'))
    expect(screen.getByLabelText<HTMLTextAreaElement>('Text').value).toBe('# Take an order\n')
    await new Promise(r => setTimeout(r, 20))
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: '# Take any order\n' } })
    await saved(broken.replace('an order', 'any order'))
    await userEvent.click(screen.getByRole('button', { name: 'Fix them' }))
    fireEvent.change(screen.getByLabelText('Properties as YAML'), { target: { value: 'name: x\ndescription: fixed' } })
    await saved('---\nname: x\ndescription: fixed\n---\n# Take any order\n')
    expect(screen.queryByText(/can’t be read/)).toBeNull()
  })

  it('can’t be changed on the Live Version', async () => {
    open('main')
    await ready()
    await userEvent.click(screen.getByRole('button', { name: 'All properties' }))
    expect(screen.getByLabelText<HTMLTextAreaElement>('Description').disabled).toBe(true)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Run mode: Interactive' }).disabled).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'View as YAML' }))
    expect(screen.getByLabelText<HTMLTextAreaElement>('Properties as YAML').readOnly).toBe(true)
  })
})

describe('the file list', () => {
  const files = () => within(screen.getByRole('navigation', { name: 'Files' }))
  it('changes arrangement and remembers it', async () => {
    open()
    await ready()
    expect(files().getByRole('button', { name: 'Take order' }).getAttribute('aria-current')).toBe('true')
    await userEvent.click(screen.getByRole('button', { name: 'Arrange files' }))
    await userEvent.click(screen.getByRole('radio', { name: /By sub-system/ }))
    expect(files().getByRole('button', { name: 'Sub-systems' })).toBeTruthy()
    expect(files().getByRole('button', { name: 'Take order' })).toBeTruthy()
    await userEvent.click(screen.getByRole('radio', { name: /^Folders/ }))
    expect(files().getByRole('button', { name: 'desk__take-order-playbook' })).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('amp-atlas-file-list')!)).toMatchObject({ arrangement: 'folders' })
  })

  it('renames a playbook, and the name inside it follows', async () => {
    open()
    await ready()
    fireEvent.contextMenu(files().getByRole('button', { name: 'Take order' }))
    await userEvent.click(screen.getByRole('button', { name: 'Rename' }))
    const name = within(document.querySelector<HTMLElement>('.modal')!).getByRole('textbox')
    await userEvent.clear(name)
    await userEvent.type(name, 'desk__serve-guest-playbook{Enter}')
    await waitFor(() => expect(fake.world.files()['.claude/skills/desk__serve-guest-playbook/SKILL.md']).toMatch(/^---\nname: desk__serve-guest-playbook/))
  })

  it('drops a file into another folder', async () => {
    open()
    await ready()
    const transfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' }
    const row = (name: string) => files().getAllByRole('button', { name }).at(-1)!.closest('.tree-item')!
    fireEvent.dragStart(row('Tips'), { dataTransfer: transfer })
    fireEvent.dragOver(row('Ideas'), { dataTransfer: transfer })
    fireEvent.drop(row('Ideas'), { dataTransfer: transfer })
    await waitFor(() => expect(fake.world.files()).toHaveProperty(['work/ideas/tips.md']))
  })
})

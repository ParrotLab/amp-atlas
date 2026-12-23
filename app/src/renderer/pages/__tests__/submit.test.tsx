import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ToastProvider } from '../../components/Toast'
import type { DraftRead } from '../../../shared/api/ask'
import type { SubmitCheck } from '../../../shared/drafts/submitCheck'
import { forgetServer } from '../../hooks/useServer'
import SubmitDialog from '../../system/SubmitDialog'
import { createFakeApi } from './fakeApi'

const riley = { login: 'riley', name: 'Riley Ash' }
const morgan = { login: 'morgan', name: 'Morgan Vale' }
const CHECK: SubmitCheck = {
  files: [{ path: 'readmes/guide.md', change: 'changed' }, { path: 'work/old.md', change: 'removed' }],
  plan: { approvals: [{ about: 'Baking', gate: false, ask: riley, orElse: [morgan] }], others: [riley, morgan], canSkip: false },
  checks: [{ about: 'Links lead somewhere', problems: [{ file: 'readmes/guide.md', message: 'There’s nothing at a.md.' }] }],
  found: [],
}
function open(check: Partial<SubmitCheck> = {}, more: Partial<Parameters<typeof SubmitDialog>[0]> = {}) {
  const { api } = createFakeApi()
  api.system.submitCheck.mockResolvedValue({ ok: true, check: { ...CHECK, ...check } })
  api.github.collaborators.mockResolvedValue({ ok: true, collaborators: [riley, morgan] })
  ;(window as unknown as { api: unknown }).api = api
  const props = { folder: '/demo', draftName: 'Spring update', flush: vi.fn(async () => {}), onSubmit: vi.fn(async () => true), onOpenFile: vi.fn(), onClose: vi.fn(), ...more }
  render(<ToastProvider><SubmitDialog {...props} /></ToastProvider>)
  return props
}
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
afterEach(cleanup)

describe('submitting a draft', () => {
  it('asks the right person, with a start on what changed', async () => {
    const { onSubmit } = open()
    await screen.findByText('Riley Ash')
    screen.getByText('For Baking')
    await userEvent.click(button('Submit for review'))
    expect(onSubmit).toHaveBeenCalledWith('Spring update', '- Changed Guide\n- Removed Old', ['riley'])
    await screen.findByText(/Riley Ash will see it in Atlas/)
  })

  it('only drops a needed reviewer once someone else can approve', async () => {
    open()
    await screen.findByText('Riley Ash')
    expect(screen.queryByRole('button', { name: 'Don’t ask Riley Ash' })).toBeNull()
    await userEvent.click(button('Ask someone else: Ask someone else'))
    await userEvent.click(screen.getByRole('option', { name: 'Morgan Vale' }))
    await userEvent.click(button('Don’t ask Riley Ash'))
    expect(screen.queryByText('Riley Ash')).toBeNull()
  })

  it('won’t send a key, and shows where it is', async () => {
    const { onOpenFile } = open({ found: [{ file: 'readmes/guide.md', line: 3, what: 'a GitHub key', level: 'key', starts: 'ghp_a1…' }] })
    await screen.findByText(/a GitHub key/)
    expect(button('Submit for review').disabled).toBe(true)
    await userEvent.click(screen.getAllByRole('button', { name: 'Guide' })[0])
    expect(onOpenFile).toHaveBeenCalledWith('readmes/guide.md')
  })

  it('says when an admin can approve it themselves', async () => {
    const { onSubmit } = open({ plan: { approvals: [{ about: 'Kitchen', gate: false, ask: null, orElse: [riley] }], others: [riley], canSkip: true } })
    await screen.findByText('You can approve Kitchen yourself.')
    await userEvent.click(button('Submit for review'))
    expect(onSubmit).toHaveBeenCalledWith('Spring update', expect.any(String), [])
  })

  it('keeps who’s already reviewing, and what was written', async () => {
    const { onSubmit } = open({}, { review: { hasPR: true, state: 'OPEN', title: 'Menu', body: 'Why', reviewers: ['morgan'] } })
    await screen.findByText('Morgan Vale')
    expect(screen.queryByText('Riley Ash')).toBeNull()
    await userEvent.click(button('Add to review'))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('Menu', 'Why', ['morgan']))
  })

  it('doesn’t ask someone GitHub won’t let in', async () => {
    const { onSubmit } = open({ plan: { ...CHECK.plan!, approvals: [{ about: 'Baking', gate: false, ask: { login: 'sam', name: 'Sam Reed' }, orElse: [] }] } })
    await screen.findByText(/can’t open this system on GitHub yet/)
    await userEvent.click(button('Submit for review'))
    expect(onSubmit).toHaveBeenCalledWith('Spring update', expect.any(String), [])
  })

  it('won’t send a new agent without an owner', async () => {
    const { onOpenFile } = open({ checks: [{ about: 'New agents and jobs have an owner', blocks: true, problems: [{ file: '.claude/agents/desk-agent.md', message: 'It needs an owner.' }] }] })
    expect((await screen.findByRole('alert')).textContent).toContain('It needs an owner.')
    expect(button('Submit for review').disabled).toBe(true)
    await userEvent.click(within(screen.getByRole('alert')).getByRole('button'))
    expect(onOpenFile).toHaveBeenCalledWith('.claude/agents/desk-agent.md')
  })

  describe('with Claude’s read', () => {
    const READ: DraftRead = { id: 'read-1', working: false, summary: 'Rye now proofs for longer.', notes: [{ about: 'brand', path: 'readmes/guide.md', message: 'The company says “guests”, not “users”.' }], error: null }
    const changes = { system: 'orders', files: [{ path: 'readmes/guide.md', before: 'a', after: 'b' }] }
    const withRead = (check: Partial<SubmitCheck> = {}) => {
      forgetServer()
      const props = open(check)
      const { api } = window as unknown as { api: ReturnType<typeof createFakeApi>['api'] }
      api.system.draftChanges.mockResolvedValue({ ok: true, changes })
      api.server.ask.mockImplementation(async call => ({ ok: true, value: call === 'startDraftRead' ? { ...READ, working: true, summary: '', notes: [] } : READ }))
      return { ...props, api }
    }

    it('starts “What changed” and says what an approver may notice', async () => {
      const { onSubmit } = withRead()
      await screen.findByText('Written by Claude from your changes. Edit freely.')
      expect(screen.getByText(/The company says “guests”/)).toBeTruthy()
      await userEvent.click(button('Submit for review'))
      expect(onSubmit).toHaveBeenCalledWith('Spring update', 'Rye now proofs for longer.', ['riley'])
    })

    it('never replaces what someone typed', async () => {
      const { onSubmit, api } = withRead()
      let finish = (_: unknown) => {}
      api.server.ask.mockImplementation(call => call === 'startDraftRead' ? new Promise(done => { finish = done }) : Promise.resolve({ ok: true, value: READ }))
      const box = await screen.findByLabelText<HTMLTextAreaElement>(/What changed/)
      await waitFor(() => expect(box.value).not.toBe(''))
      await userEvent.clear(box); await userEvent.type(box, 'My own words')
      finish({ ok: true, value: READ })
      await screen.findByText(/The company says “guests”/)
      await userEvent.click(button('Submit for review'))
      expect(onSubmit).toHaveBeenCalledWith('Spring update', 'My own words', ['riley'])
    })

    it('doesn’t send a key to be read', async () => {
      const { api } = withRead({ found: [{ file: 'readmes/guide.md', line: 3, what: 'a GitHub key', level: 'key', starts: 'ghp_a1…' }] })
      await screen.findByText(/a GitHub key/)
      expect(api.system.draftChanges).not.toHaveBeenCalled()
    })
  })
})

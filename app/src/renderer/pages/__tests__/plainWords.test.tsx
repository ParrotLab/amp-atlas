import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import InboxRow from '../../components/InboxRow'
import { setNewLook } from '../../utils/newLook'

const row = (over: Partial<Parameters<typeof InboxRow>[0]> = {}) => render(
  <MemoryRouter>
    <InboxRow to="/r" title="Spring" meta="" color="" icon={null} action="review" badge="inreview" url="https://github.com/demo/system/pull/7"
      onPublish={vi.fn()} onMakeEdits={vi.fn()} {...over} />
  </MemoryRouter>,
)
afterEach(() => { cleanup(); localStorage.clear() })

describe('links to GitHub', () => {
  it('stay in the old look', async () => {
    setNewLook(false)
    row()
    await userEvent.click(screen.getByLabelText('More actions'))
    expect(screen.getByText('View on GitHub')).toBeTruthy()
  })

  it('are gone in the new look, along with a menu that would be empty', async () => {
    setNewLook(true)
    row()
    expect(screen.queryByLabelText('More actions')).toBeNull()
    cleanup()
    row({ action: 'view' })
    await userEvent.click(screen.getByLabelText('More actions'))
    expect(screen.getByText('Make edits')).toBeTruthy()
    expect(screen.queryByText('View on GitHub')).toBeNull()
  })
})

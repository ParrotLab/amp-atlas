import { render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from '../App'
import CouldNotOpen from '../components/CouldNotOpen'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })
const open = (status: () => Promise<unknown>) => {
  Object.assign(window, { api: { auth: { status } } })
  render(<CouldNotOpen><App /></CouldNotOpen>)
}

it('says it’s opening while it waits', () => {
  open(() => new Promise(() => {}))
  expect(screen.getByRole('status').textContent).toBe('Opening Atlas…')
})

it('says what went wrong instead of staying blank', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  open(async () => { throw new Error('No sign-in file') })
  expect((await screen.findByRole('alert')).textContent).toMatch(/Something went wrong.*No sign-in file.*Try again/)
})

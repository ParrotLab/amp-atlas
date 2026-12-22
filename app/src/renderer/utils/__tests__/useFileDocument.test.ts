import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { useFileDocument } from '../../hooks/useFileDocument'

// A published update can change the open file while someone is typing. Neither text may vanish.
let disk = ''
const writeFile = vi.fn(async (_p: string, content: string) => { disk = content; return { ok: true } })
beforeEach(() => {
  disk = '# Live\n'
  writeFile.mockClear()
  ;(window as unknown as { api: unknown }).api = { fs: { readFile: async () => ({ ok: true, content: disk }), writeFile } }
})
afterEach(cleanup)

async function typedOverAnUpdate() {
  const { result } = renderHook(() => useFileDocument('/a.md', false))
  await waitFor(() => expect(result.current.body).toContain('Live'))
  await act(() => new Promise(r => setTimeout(r, 5)))
  act(() => result.current.updateBody('# Typed\n'))
  disk = '# Published\n'
  await act(() => result.current.flush())
  expect(writeFile).not.toHaveBeenCalled()
  expect(result.current.externalPrompt).toBe(true)
  return result
}

it('saves what was typed when the file is as it was left', async () => {
  const { result } = renderHook(() => useFileDocument('/a.md', false))
  await waitFor(() => expect(result.current.body).toContain('Live'))
  await act(() => new Promise(r => setTimeout(r, 5)))
  act(() => result.current.updateBody('# Typed\n'))
  await act(() => result.current.flush())
  expect(disk).toBe('# Typed\n')
})

it('asks before writing over an update, and saves the typed text when that is kept', async () => {
  const result = await typedOverAnUpdate()
  act(() => result.current.resolveExternal('keep'))
  await act(() => result.current.flush())
  expect(disk).toBe('# Typed\n')
})

it('shows the update when that is chosen, and never writes the typed text later', async () => {
  const result = await typedOverAnUpdate()
  act(() => result.current.updateBody('# Typed more\n'))
  act(() => result.current.resolveExternal('reload'))
  await act(() => new Promise(r => setTimeout(r, 700)))
  expect(result.current.body).toContain('Published')
  expect(disk).toBe('# Published\n')
})

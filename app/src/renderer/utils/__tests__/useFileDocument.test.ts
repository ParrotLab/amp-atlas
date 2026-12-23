import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { useFileDocument } from '../../hooks/useFileDocument'

// A published update or Claude can change the open file while someone is typing. Neither text may vanish.
const LIVE = '# Live\n\nOne\n\nTwo\n'
let disk: Record<string, string> = {}
let broken = false
const writeFile = vi.fn(async (p: string, content: string, expected?: string) => {
  if (broken) return { ok: false, error: 'This computer is out of space.' }
  if (!(p in disk)) return { ok: false, gone: true }
  if (expected !== undefined && disk[p] !== expected && disk[p] !== content) return { ok: false, changed: disk[p] }
  disk[p] = content
  return { ok: true }
})
beforeEach(() => {
  disk = { '/a.md': LIVE, '/b.md': '# B\n' }
  broken = false
  writeFile.mockClear()
  ;(window as unknown as { api: unknown }).api = { fs: { readFile: async (p: string) => ({ ok: p in disk, content: disk[p] }), writeFile } }
})
afterEach(cleanup)

const pause = (ms = 5) => act(() => new Promise(r => setTimeout(r, ms)))
async function open() {
  const view = renderHook(({ path }) => useFileDocument(path, false), { initialProps: { path: '/a.md' } })
  await waitFor(() => expect(view.result.current.body).toContain('Live'))
  await pause()
  return view
}
async function typedOver(typed: string, elsewhere: string) {
  const { result } = await open()
  act(() => result.current.updateBody(typed))
  disk['/a.md'] = elsewhere
  await act(() => result.current.flush())
  expect(disk['/a.md']).toBe(elsewhere)
  expect(result.current.clash).not.toBeNull()
  return result
}

it('saves what was typed when the file is as it was left', async () => {
  const { result } = await open()
  act(() => result.current.updateBody('# Typed\n'))
  await act(() => result.current.flush())
  expect(disk['/a.md']).toBe('# Typed\n')
})

it('saves what was typed a moment before opening another file, in the right file', async () => {
  const { result, rerender } = await open()
  act(() => result.current.updateBody('# Typed\n'))
  rerender({ path: '/b.md' })
  await waitFor(() => expect(result.current.body).toContain('B'))
  await pause()
  expect(disk).toEqual({ '/a.md': '# Typed\n', '/b.md': '# B\n' })
})

it('doesn’t bring back a file that was deleted', async () => {
  const { result, unmount } = await open()
  act(() => result.current.updateBody('# Typed\n'))
  delete disk['/a.md']
  unmount()
  await pause()
  expect(disk).toEqual({ '/b.md': '# B\n' })
})

it('isn’t confused by its own saves when they follow each other closely', async () => {
  const { result } = await open()
  act(() => result.current.updateBody('# One\n'))
  let first!: Promise<void>
  act(() => { first = result.current.flush() })
  act(() => result.current.updateBody('# Two\n'))
  await act(async () => { await Promise.all([first, result.current.flush(), result.current.reconcile()]) })
  expect(result.current.clash).toBeNull()
  expect(disk['/a.md']).toBe('# Two\n')
})

it('saves the typed text when that is kept', async () => {
  const result = await typedOver('# Typed\n', '# Published\n')
  expect(result.current.clash?.both).toBeNull()
  await act(() => result.current.settleClash('mine'))
  await act(() => result.current.flush())
  expect(disk['/a.md']).toBe('# Typed\n')
})

it('keeps both when they changed different parts, with what was typed since', async () => {
  const result = await typedOver(LIVE.replace('One', 'One, typed'), LIVE.replace('Two', 'Two, published'))
  act(() => result.current.updateBody(LIVE.replace('One', 'One, typed more')))
  await act(() => result.current.settleClash('both'))
  expect(disk['/a.md']).toBe('# Live\n\nOne, typed more\n\nTwo, published\n')
  expect(result.current.body).toBe(disk['/a.md'])
  await pause(700)
  expect(disk['/a.md']).toBe('# Live\n\nOne, typed more\n\nTwo, published\n')
})

it('shows the other version when that is chosen, and never writes the typed text later', async () => {
  const result = await typedOver('# Typed\n', '# Published\n')
  act(() => result.current.updateBody('# Typed more\n'))
  await act(() => result.current.settleClash('theirs'))
  await pause(700)
  expect(result.current.body).toContain('Published')
  expect(disk['/a.md']).toBe('# Published\n')
})

it('says when a save didn’t work, and saves when asked again', async () => {
  const { result } = await open()
  broken = true
  act(() => result.current.updateBody('# Typed\n'))
  await act(() => result.current.flush())
  expect(result.current.saveError).toBe('This computer is out of space.')
  broken = false
  act(() => result.current.saveAgain())
  await act(() => result.current.flush())
  expect(result.current.saveError).toBe('')
  expect(disk['/a.md']).toBe('# Typed\n')
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LiveEvent } from '../../shared/api/types'
import { eventReader, listenLive } from '../live'

vi.mock('../logger', () => ({ logError: vi.fn() }))

const HELLO = 'event: hello\ndata: {"needsMe":2,"fyi":0}\n\n'

it('reads events however the connection cuts them up, and skips ones it can’t read', () => {
  const heard: LiveEvent[] = []
  const read = eventReader(e => heard.push(e))
  const all = `: still here\n\n${HELLO}event: run\ndata: not json\n\nevent: changed\r\ndata: {"what":"stop",\r\ndata: "system":null}\r\n\r\n`
  for (const letter of all) read(letter)
  expect(heard).toEqual([{ event: 'hello', data: { needsMe: 2, fyi: 0 } }, { event: 'changed', data: { what: 'stop', system: null } }])
})

describe('staying connected', () => {
  let open: ReadableStreamDefaultController<Uint8Array>[]
  let signals: AbortSignal[]
  let heard: string[]
  const say = (text: string) => open.at(-1)!.enqueue(new TextEncoder().encode(text))
  const connect = vi.fn(async (signal: AbortSignal): Promise<Response | null> => {
    signals.push(signal)
    return new Response(new ReadableStream<Uint8Array>({ start: c => { open.push(c); signal.addEventListener('abort', () => { try { c.error(new Error('gone')) } catch { /* closed */ } }) } }))
  })
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  let live: ReturnType<typeof listenLive>
  beforeEach(async () => {
    vi.useFakeTimers()
    open = []; signals = []; heard = []
    connect.mockClear()
    live = listenLive({ connect, onEvent: e => heard.push(e.event) })
    await pass(0)
  })
  afterEach(() => { live.stop(); vi.useRealTimers() })

  it('connects again after the connection ends, or says nothing for a minute', async () => {
    say(HELLO)
    await pass(0)
    open[0].close()
    await pass(5_000)
    expect([heard, connect.mock.calls.length]).toEqual([['hello'], 2])
    say(': still here\n\n')
    await pass(50_000)
    expect(signals[1].aborted).toBe(false)
    await pass(10_000)
    expect(signals[1].aborted).toBe(true)
    await pass(10_000)
    expect(connect).toHaveBeenCalledTimes(3)
  })

  it('tries right away when asked, unless it’s already connected', async () => {
    live.tryNow()
    await pass(0)
    expect(connect).toHaveBeenCalledTimes(1)
    connect.mockResolvedValueOnce(null)
    open[0].close()
    await pass(5_000)
    expect(connect).toHaveBeenCalledTimes(2)
    live.tryNow()
    await pass(0)
    expect(connect).toHaveBeenCalledTimes(3)
    say(HELLO)
    await pass(0)
    expect(heard).toEqual(['hello'])
  })

  it('waits longer each time while the server is down, and stops when told to', async () => {
    connect.mockRejectedValue(new Error('down'))
    open[0].close()
    await pass(5_000)
    expect(connect).toHaveBeenCalledTimes(2)
    await pass(9_000)
    expect(connect).toHaveBeenCalledTimes(2)
    await pass(1_000)
    expect(connect).toHaveBeenCalledTimes(3)
    live.stop()
    await pass(3_600_000)
    expect(connect).toHaveBeenCalledTimes(3)
    connect.mockReset()
  })
})

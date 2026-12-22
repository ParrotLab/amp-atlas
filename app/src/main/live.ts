import type { LiveEvent } from '../shared/api/types'
import { logError } from './logger'

const QUIET = 60_000
const SOONEST = 5_000
const LATEST = 5 * 60_000

/** Turns the pieces a connection arrives in into whole events. Lines starting with a colon only say it's alive. */
export function eventReader(onEvent: (event: LiveEvent) => void): (piece: string) => void {
  let rest = ''
  return (piece) => {
    rest = (rest + piece).replace(/\r\n/g, '\n')
    const blocks = rest.split('\n\n')
    rest = blocks.pop() ?? ''
    for (const block of blocks) {
      let event = ''
      const data: string[] = []
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim()
        else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
      }
      if (!event || !data.length) continue
      try { onEvent({ event, data: JSON.parse(data.join('\n')) } as LiveEvent) } catch (error) { logError('live', error) }
    }
  }
}

export interface LiveDeps {
  /** Opens the connection as the person who's signed in. Null when there's no server that offers this. */
  connect: (signal: AbortSignal) => Promise<Response | null>
  onEvent: (event: LiveEvent) => void
}

/** Hears from the company's server as things happen, and connects again whenever that stops. */
export function listenLive({ connect, onEvent }: LiveDeps): { stop: () => void; tryNow: () => void } {
  let stopped = false
  let wait = SOONEST
  let current: AbortController | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const listen = async (): Promise<void> => {
    timer = undefined
    const connection = new AbortController()
    current = connection
    let quiet = setTimeout(() => connection.abort(), QUIET)
    try {
      const res = await connect(connection.signal)
      if (!res?.ok || !res.body) { wait = res ? wait : LATEST; return }
      const text = new TextDecoder()
      const read = eventReader((event) => {
        wait = SOONEST
        if (!stopped) onEvent(event)
      })
      for await (const piece of res.body) {
        clearTimeout(quiet)
        quiet = setTimeout(() => connection.abort(), QUIET)
        read(text.decode(piece as Uint8Array, { stream: true }))
      }
    } catch { /* The connection was lost, or went quiet. */ } finally {
      clearTimeout(quiet)
      connection.abort()
      if (!stopped) timer = setTimeout(() => void listen(), wait)
      wait = Math.min(wait * 2, LATEST)
    }
  }
  void listen()
  return {
    stop: () => { stopped = true; clearTimeout(timer); current?.abort() },
    /** Don't wait for the next try. Does nothing while it's connected. */
    tryNow: () => {
      if (stopped || !timer) return
      clearTimeout(timer)
      wait = SOONEST
      void listen()
    },
  }
}

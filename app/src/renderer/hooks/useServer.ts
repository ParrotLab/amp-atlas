import { useCallback, useEffect, useRef, useState } from 'react'
import type { Answer, NoAnswer, ServerCalls } from '../../shared/api/calls'
import type { Page } from '../../shared/api/types'
import { AUTH_CHANGED_EVENT } from './useAuth'

export interface Failure { reason: NoAnswer; error: string }

export interface Loaded<T> {
  /** The newest answer. It stays while a later one is on its way or failed. */
  value: T | null
  failure: Failure | null
  reload: () => Promise<void>
}

const CHANGED = 'amp:server-changed'
/** Say that something was decided, paused or started, so everything on screen asks again. */
export const serverChanged = (): void => { window.dispatchEvent(new Event(CHANGED)) }

// Kept between pages, so going back to one shows what was there and then updates it.
const kept = new Map<string, unknown>()
export const forgetServer = (): void => kept.clear()
// The next person to sign in on this computer may not be allowed to see it.
window.addEventListener(AUTH_CHANGED_EVENT, forgetServer)

/** Load something now, whenever anything changes, and every so often while the window can be seen. */
function useLoad<T>(key: string | null, load: () => Promise<Answer<T>>, every?: number): Loaded<T> {
  const [got, setGot] = useState<{ key: string; value: T | null; failure: Failure | null } | null>(null)
  const latest = useRef({ key, load, turn: 0 })
  useEffect(() => { latest.current.key = key; latest.current.load = load })

  const reload = useCallback(async () => {
    if (!key || latest.current.key !== key) return
    const turn = ++latest.current.turn
    const answer = await latest.current.load().catch((): Answer<T> => ({ ok: false, reason: 'server_error', error: 'Something went wrong. Try again.' }))
    if (turn !== latest.current.turn) return
    if (answer.ok) kept.set(key, answer.value)
    // What someone may no longer see shouldn't stay on their screen.
    else if (answer.reason !== 'offline' && answer.reason !== 'server_error') kept.delete(key)
    setGot({ key, value: (kept.get(key) as T | undefined) ?? null, failure: answer.ok ? null : answer })
  }, [key])

  useEffect(() => {
    if (!key) return
    const now = latest.current
    now.key = key
    void reload()
    const again = () => void reload()
    window.addEventListener(CHANGED, again)
    window.addEventListener('online', again)
    const timer = every ? setInterval(() => { if (!document.hidden) again() }, every) : undefined
    return () => {
      now.turn++ // an answer that's still on its way is for a screen that's gone
      clearInterval(timer)
      window.removeEventListener(CHANGED, again)
      window.removeEventListener('online', again)
    }
  }, [key, every, reload])

  const current = got?.key === key ? got : null
  return { value: current ? current.value : key ? (kept.get(key) as T | undefined) ?? null : null, failure: current?.failure ?? null, reload }
}

/** One answer from the company's server. Pass null for the call to ask nothing yet. */
export function useServer<K extends keyof ServerCalls>(call: K | null, args: Parameters<ServerCalls[K]>, every?: number): Loaded<ReturnType<ServerCalls[K]>> {
  return useLoad(call && JSON.stringify([call, ...args]), () => window.api.server.ask(call!, ...args), every)
}

type Paged = 'inbox' | 'runs' | 'toolCalls'
type Item<K extends Paged> = ReturnType<ServerCalls[K]>['items'][number]

export interface Pages<T> extends Loaded<T[]> {
  /** Get the next page, when there is one. */
  more: (() => void) | null
}

/** A list that grows a page at a time. Asking again reads every page that's open, so nothing falls between two of them. */
export function usePages<K extends Paged>(call: K | null, query: Parameters<ServerCalls[K]>[0], every?: number): Pages<Item<K>> {
  const base = call && JSON.stringify([call, query])
  const [open, setOpen] = useState({ base, pages: 1 })
  const pages = open.base === base ? open.pages : 1

  const loaded = useLoad<Page<Item<K>>>(base && `${base} ${pages}`, async () => {
    const items: Item<K>[] = []
    let next: string | null = null
    for (let i = 0; i < pages && (i === 0 || next); i++) {
      const asked = [{ ...query, ...(next && { cursor: next }) }] as Parameters<ServerCalls[K]>
      const answer = await window.api.server.ask(call!, ...asked) as Answer<Page<Item<K>>>
      if (!answer.ok) return answer
      items.push(...answer.value.items)
      next = answer.value.next
    }
    return { ok: true, value: { items, next } }
  }, every)
  // While the next page loads, keep showing the ones before it.
  const before = pages > 1 ? kept.get(`${base} ${pages - 1}`) as Page<Item<K>> | undefined : undefined
  const value = loaded.value ?? before ?? null
  return {
    value: value?.items ?? null, failure: loaded.failure, reload: loaded.reload,
    more: loaded.value?.next ? () => setOpen({ base, pages: pages + 1 }) : null,
  }
}

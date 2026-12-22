import { useSyncExternalStore } from 'react'

/** A group of choices one person makes for themselves, kept on this computer. */
export function personalSetting<T extends object>(key: string, defaults: T) {
  const changed = `${key}:changed`
  let last: { stored: string | null; setting: T } = { stored: null, setting: defaults }

  const get = (): T => {
    const stored = localStorage.getItem(key)
    if (stored !== last.stored) {
      let saved: Partial<T> = {}
      try { saved = JSON.parse(stored ?? '{}') as Partial<T> } catch { /* use the defaults */ }
      last = { stored, setting: { ...defaults, ...saved } }
    }
    return last.setting
  }
  const set = (change: Partial<T>): void => {
    localStorage.setItem(key, JSON.stringify({ ...get(), ...change }))
    window.dispatchEvent(new Event(changed))
  }
  const subscribe = (notify: () => void) => {
    window.addEventListener(changed, notify)
    return () => window.removeEventListener(changed, notify)
  }
  return { get, set, use: (): T => useSyncExternalStore(subscribe, get) }
}

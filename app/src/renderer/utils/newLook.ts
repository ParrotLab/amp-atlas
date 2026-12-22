import { useSyncExternalStore } from 'react'

// The v2 frame ships behind this switch until it is ready to replace the current one. It only
// changes how the app is framed: both looks read and write the same systems, tabs and drafts.
const KEY = 'amp-atlas-new-look'
const CHANGED = 'amp:new-look-changed'

const isOn = () => localStorage.getItem(KEY) === 'on'

/** Mark the page so styles can follow the switch. Call once before the first render. */
export function applyNewLook(): void {
  document.documentElement.toggleAttribute('data-new-look', isOn())
}

export function setNewLook(on: boolean): void {
  localStorage.setItem(KEY, on ? 'on' : 'off')
  applyNewLook()
  window.dispatchEvent(new Event(CHANGED))
}

export function useNewLook(): boolean {
  return useSyncExternalStore(notify => {
    window.addEventListener(CHANGED, notify)
    return () => window.removeEventListener(CHANGED, notify)
  }, isOn)
}

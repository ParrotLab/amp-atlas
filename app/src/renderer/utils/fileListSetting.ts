import { useSyncExternalStore } from 'react'

export type Arrangement = 'folders' | 'sections' | 'sub-systems'
export interface FileListSetting {
  arrangement: Arrangement
  /** “Take order” instead of “desk__take-order-playbook”. */
  friendlyNames: boolean
  showExtensions: boolean
}

// Each person's own choice. It changes how files are listed, never the files.
const KEY = 'amp-atlas-file-list'
const CHANGED = 'amp:file-list-changed'
const DEFAULT: FileListSetting = { arrangement: 'sections', friendlyNames: true, showExtensions: false }

let last: { stored: string | null; setting: FileListSetting } = { stored: null, setting: DEFAULT }

export function getFileListSetting(): FileListSetting {
  const stored = localStorage.getItem(KEY)
  if (stored !== last.stored) {
    let saved: Partial<FileListSetting> = {}
    try { saved = JSON.parse(stored ?? '{}') as Partial<FileListSetting> } catch { /* use the defaults */ }
    last = { stored, setting: { ...DEFAULT, ...saved } }
  }
  return last.setting
}

export function setFileListSetting(change: Partial<FileListSetting>): void {
  localStorage.setItem(KEY, JSON.stringify({ ...getFileListSetting(), ...change }))
  window.dispatchEvent(new Event(CHANGED))
}

export function useFileListSetting(): FileListSetting {
  return useSyncExternalStore(notify => {
    window.addEventListener(CHANGED, notify)
    return () => window.removeEventListener(CHANGED, notify)
  }, getFileListSetting)
}

import { useSyncExternalStore } from 'react'

/** Something Claude was asked to do in the cloud, until it's back as a draft and for a day after. */
export interface WaitingWork {
  id: string
  systemId: string
  title: string
  startedAt: string
  /** Set once it's a draft. */
  branch?: string
  foundAt?: string
}

const KEY = 'amp-cloud-work-v1'
const DAY = 24 * 60 * 60_000
const heard = new Set<() => void>()
let text: string | null | undefined
let list: WaitingWork[] = []

export function cloudWork(): WaitingWork[] {
  const now = localStorage.getItem(KEY)
  if (now !== text) {
    text = now
    try { list = JSON.parse(now ?? '[]') as WaitingWork[] } catch { list = [] }
  }
  return list
}

function write(work: WaitingWork[]): void {
  localStorage.setItem(KEY, JSON.stringify(work))
  heard.forEach(tell => tell())
}

export const waitFor = (work: Omit<WaitingWork, 'startedAt'>): void => write([...cloudWork(), { ...work, startedAt: new Date().toISOString() }])
export const stopWaiting = (id: string): void => write(cloudWork().filter(w => w.id !== id))
export const markFound = (id: string, branch: string): void =>
  write(cloudWork().map(w => w.id === id ? { ...w, branch, foundAt: new Date().toISOString() } : w))

/** What Atlas still looks for. Claude can add more for a while after its work was first found. */
export const stillLooking = (): WaitingWork[] => cloudWork().filter(w => !w.foundAt || Date.now() - Date.parse(w.foundAt) < DAY)

export const useCloudWork = (): WaitingWork[] =>
  useSyncExternalStore(tell => { heard.add(tell); return () => { heard.delete(tell) } }, cloudWork)

/** A short name for a draft, from what the person asked for. */
export function titleFrom(request: string): string {
  const line = request.trim().split('\n')[0].replace(/[.!?:\s]+$/, '')
  if (line.length <= 48) return line
  const cut = line.slice(0, 48)
  return cut.slice(0, cut.lastIndexOf(' ') > 20 ? cut.lastIndexOf(' ') : 48)
}

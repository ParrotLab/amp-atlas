import type { SystemConfig } from './systemStore'

const KEY = 'amp-open-draft-v1'

export const isLive = (branch: string | null | undefined): boolean => branch === 'main' || branch === 'master'

function read(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} }
}

/** The draft to show when a system opens. Null means whatever its own folder holds, usually the Live Version. */
export const rememberedDraft = (systemId: string): string | undefined => read()[systemId]

export function rememberDraft(systemId: string, branch: string | null): void {
  const all = read()
  if (branch) all[systemId] = branch
  else delete all[systemId]
  localStorage.setItem(KEY, JSON.stringify(all))
}

const SHOW = 'amp:show-draft'

/** Show a draft that was made outside the system's own page, even when that page is open. */
export function showDraft(systemId: string, branch: string): void {
  rememberDraft(systemId, branch)
  window.dispatchEvent(new Event(SHOW))
}
export function onShowDraft(show: () => void): () => void {
  window.addEventListener(SHOW, show)
  return () => window.removeEventListener(SHOW, show)
}

/**
 * Open the Live Version or a draft of a system, and return the folder to work in. Every
 * draft has a folder of its own.
 */
export async function openVersion(
  system: Pick<SystemConfig, 'id' | 'folderPath'>, branch: string,
): Promise<{ ok: boolean; folder: string; error?: string }> {
  const home = system.folderPath
  const r = await window.api.drafts.open(home, branch)
  if (!r.ok || !r.folder) return { ok: false, folder: home, error: r.error }
  rememberDraft(system.id, isLive(branch) ? null : branch)
  return { ok: true, folder: r.folder }
}

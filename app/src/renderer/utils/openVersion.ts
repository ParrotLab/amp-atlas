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

/**
 * Open the Live Version or a draft of a system, and return the folder to work in. In the new look
 * every draft has a folder of its own. The old look swaps the files in the system's folder, except
 * for drafts that already have their own.
 */
export async function openVersion(
  system: Pick<SystemConfig, 'id' | 'folderPath'>, branch: string, ownFolders: boolean,
): Promise<{ ok: boolean; folder: string; error?: string }> {
  const home = system.folderPath
  let folder = home
  if (ownFolders) {
    const r = await window.api.drafts.open(home, branch)
    if (!r.ok || !r.folder) return { ok: false, folder: home, error: r.error }
    folder = r.folder
  } else {
    const own = isLive(branch) ? undefined : (await window.api.drafts.list(home)).folders?.find(d => d.branch === branch)
    if (own) folder = own.folder
    else {
      const r = await window.api.git.switchBranch(home, branch)
      if (!r.ok) return { ok: false, folder: home, error: r.error }
    }
  }
  rememberDraft(system.id, isLive(branch) ? null : branch)
  return { ok: true, folder }
}

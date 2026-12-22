import { useEffect, useState } from 'react'
import { useNewLook } from '../utils/newLook'
import { openVersion, rememberDraft, rememberedDraft } from '../utils/openVersion'
import type { SystemConfig } from '../utils/systemStore'

interface Showing { home: string; folder: string; branch?: string }

/** Which version of a system is on screen, and the folder its files are in. */
export function useOpenVersion(system: SystemConfig | undefined) {
  /** In the new look each draft has its own folder, so nothing has to be saved before switching. */
  const ownFolders = useNewLook()
  const home = system?.folderPath ?? ''
  const systemId = system?.id
  const [showing, setShowing] = useState<Showing>()

  // Come back to the draft that was open last time, if its folder is still there.
  useEffect(() => {
    const branch = systemId && rememberedDraft(systemId)
    if (!home || !branch) return
    let cancelled = false
    window.api.drafts.list(home).then(r => {
      const own = r.folders?.find(d => d.branch === branch)
      if (!own && systemId) rememberDraft(systemId, null)
      if (!cancelled) setShowing({ home, folder: own?.folder ?? home, branch: own && branch })
    })
    return () => { cancelled = true }
  }, [home, systemId])

  const current: Showing | undefined = showing?.home === home ? showing
    : systemId && rememberedDraft(systemId) ? undefined : { home, folder: home }

  const show = (branch: string, folder: string) => {
    if (systemId) rememberDraft(systemId, branch)
    setShowing({ home, folder, branch })
  }
  const open = async (branch: string): Promise<{ ok: boolean; folder: string; error?: string }> => {
    if (!system) return { ok: false, folder: home }
    const r = await openVersion(system, branch, ownFolders)
    if (r.ok) setShowing({ home, folder: r.folder, branch })
    return r
  }

  return { ownFolders, home, rootPath: current?.folder ?? '', branch: current?.branch, finding: !!home && !current, open, show }
}

export type OpenVersion = ReturnType<typeof useOpenVersion>

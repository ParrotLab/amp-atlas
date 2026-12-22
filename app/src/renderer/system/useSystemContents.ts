import { useEffect, useState } from 'react'
import type { SystemMetrics } from '../../shared/metrics'
import type { SystemAbout } from '../../shared/company/about'
import type { System } from '../../shared/system/readSystem'

export interface SystemContents {
  /** Every file and folder, by its path inside the system. */
  files: string[]
  folders: string[]
  system: System
  /** The system's id in the company's settings. */
  id: string | null
  /** The system's name in the company's settings. */
  name: string | null
  /** What else the company's settings say about it. */
  about: SystemAbout | null
  /** Its KPIs, for people who can see them. */
  metrics: SystemMetrics | null
}

/** What a system holds, read again whenever `version` changes. Null until the first read. */
export function useSystemContents(rootPath: string, version: number, on: boolean): SystemContents | null {
  const [contents, setContents] = useState<{ rootPath: string; value: SystemContents } | null>(null)

  useEffect(() => {
    if (!rootPath || !on) return
    let cancelled = false
    void Promise.all([
      window.api.fs.listFiles(rootPath), window.api.fs.listFolders(rootPath), window.api.system.read(rootPath),
    ]).then(([files, folders, read]) => {
      if (cancelled) return
      const system = read.system ?? { subSystems: [], playbooks: [], agents: [], needsFixing: [] }
      setContents({ rootPath, value: { files: files.files, folders: folders.folders, system, id: read.id ?? null, name: read.name ?? null, about: read.about ?? null, metrics: read.metrics ?? null } })
    })
    return () => { cancelled = true }
  }, [rootPath, version, on])

  return contents?.rootPath === rootPath ? contents.value : null
}

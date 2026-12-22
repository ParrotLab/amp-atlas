import { useCallback, useEffect, useState } from 'react'
import type { Tab } from '../components/TabBar'
import { getStoredTabs, setStoredTabs, StoredTab } from '../utils/tabStore'

export type PinnedTab = 'map' | 'overview'

/** The open files of one system: which tabs there are, which is showing, and remembering both per draft. */
export function useTabs(systemId: string | undefined, rootPath: string, branch: string, wanted: { path: string; done: () => void } | null = null) {
  const [tabs, setTabs] = useState<Tab[]>([])
  const [selectedFile, setSelectedFile] = useState<string>()

  /** One of the pages that are always open, when that's showing instead of a file. */
  const [pinned, setPinned] = useState<PinnedTab | null>(null)

  /** The folder whose tabs are back from last time. */
  const [restored, setRestored] = useState('')

  const open = useCallback((path: string) => {
    setPinned(null)
    setSelectedFile(path)
    setTabs(prev => prev.some(t => t.path === path) ? prev : [...prev, { path, name: path.split('/').pop() || '' }])
  }, [])

  const select = useCallback((path: string) => { setPinned(null); setSelectedFile(path) }, [])

  const close = useCallback((path: string) => {
    // Compute the next selection OUTSIDE the setTabs updater — calling setSelectedFile
    // inside a state updater is a side-effect that makes the selection (and the file
    // content that follows it) update unreliably.
    const idx = tabs.findIndex(t => t.path === path)
    const updated = tabs.filter(t => t.path !== path)
    setTabs(updated)
    if (path === selectedFile) {
      setSelectedFile(updated.length ? updated[Math.min(idx, updated.length - 1)]?.path : undefined)
    }
  }, [tabs, selectedFile])

  const clear = useCallback(() => { setTabs([]); setSelectedFile(undefined) }, [])

  /** Close the tabs of a deleted file, or of every file inside a deleted folder. */
  const closeDeleted = (absPath: string) => {
    const removed = (p: string) => p === absPath || p.startsWith(absPath + '/')
    const remaining = tabs.filter(t => !removed(t.path))
    if (remaining.length !== tabs.length) setTabs(remaining)
    if (selectedFile && removed(selectedFile)) setSelectedFile(remaining[remaining.length - 1]?.path)
  }

  const reorder = (fromPath: string, toIndex: number) => setTabs(prev => {
    const fromIdx = prev.findIndex(t => t.path === fromPath)
    if (fromIdx < 0) return prev
    const arr = [...prev]
    const [moved] = arr.splice(fromIdx, 1)
    const adj = fromIdx < toIndex ? toIndex - 1 : toIndex
    arr.splice(Math.max(0, Math.min(adj, arr.length)), 0, moved)
    return arr
  })

  // Keep open tabs (and the active file) pointed at a renamed/moved path — incl. descendants
  // of a moved/renamed folder — so tabs update in place instead of going stale or duplicating.
  const repoint = (from: string, to: string) => {
    const remap = (path: string): string | null =>
      path === from ? to : path.startsWith(from + '/') ? to + path.slice(from.length) : null
    setTabs(prev => prev.map(t => {
      const np = remap(t.path)
      return np ? { ...t, path: np, name: np.split('/').pop() || t.name } : t
    }))
    setSelectedFile(cur => (cur ? remap(cur) ?? cur : cur))
  }

  /** Read the open file from disk again, by briefly closing it. */
  const reloadSelected = () => {
    if (!selectedFile) return
    setSelectedFile(undefined)
    setTimeout(() => setSelectedFile(selectedFile), 100)
  }

  const remember = useCallback(() => {
    // Only when non-empty, so transient clears (e.g. during a branch switch) don't wipe saved state.
    if (systemId && branch && tabs.length > 0) setStoredTabs(systemId, branch, { tabs, active: selectedFile, root: rootPath })
  }, [systemId, rootPath, branch, tabs, selectedFile])

  /** Open the same files in another draft when it opens, and maybe one that only exists there. */
  const carryTo = (branchName: string, alsoOpen?: string) => {
    const also = alsoOpen ? [{ path: alsoOpen, name: alsoOpen.split('/').pop() || '' }] : []
    if (systemId) setStoredTabs(systemId, branchName, { tabs: [...tabs, ...also], active: alsoOpen ?? selectedFile, root: rootPath })
  }
  useEffect(() => { remember() }, [remember])

  // Restore the tabs saved for a given branch (System + branch), skipping files that no longer
  // exist on that branch; falls back to README.md, else leaves the editor empty. Shared by the
  // system-open effect and the branch switcher so both behave identically.
  const restore = useCallback(async (branchName: string): Promise<void> => {
    if (!systemId || !rootPath) return
    const saved = getStoredTabs(systemId, branchName)
    const here = (path: string) => saved?.root && path.startsWith(saved.root + '/') ? rootPath + path.slice(saved.root.length) : path
    const active = saved?.active && here(saved.active)
    const valid: StoredTab[] = []
    for (const t of (saved?.tabs ?? []).map(t => ({ ...t, path: here(t.path) }))) {
      // Only restore tabs under THIS system's folder (guards against stale cross-system tabs).
      if (!t.path.startsWith(rootPath + '/')) continue
      const s = await window.api.fs.stat(t.path)   // file may not exist on this branch — skip if so
      if (s.ok) valid.push(t)
    }
    if (valid.length > 0) {
      setTabs(valid)
      setSelectedFile(active && valid.some(t => t.path === active) ? active : valid[0].path)
      return
    }
    const readme = `${rootPath}/README.md`
    const s = await window.api.fs.stat(readme)
    if (s.ok) { setTabs([{ path: readme, name: 'README.md' }]); setSelectedFile(readme) }
    else clear()
  }, [systemId, rootPath, clear])

  // Opening a system: restore the current branch's previously-open tabs.
  useEffect(() => {
    if (!systemId || !rootPath) return
    let cancelled = false
    ;(async () => {
      const st = await window.api.git.status(rootPath)
      const cur = (st.ok && st.status ? st.status.current : '') || 'main'
      if (!cancelled) await restore(cur)
      if (!cancelled) setRestored(rootPath)
    })()
    return () => { cancelled = true }
  }, [systemId, rootPath, restore])

  // A link to one file, opened beside the tabs from last time. It may not exist in the open draft.
  const { path: wantedPath, done } = wanted ?? {}
  useEffect(() => {
    if (!wantedPath || !rootPath || restored !== rootPath) return
    const path = `${rootPath}/${wantedPath}`
    void window.api.fs.stat(path).then(s => { if (s.ok) open(path); done?.() })
  }, [wantedPath, done, rootPath, restored, open])

  return { tabs, selectedFile, open, select, pinned, pin: setPinned, close, closeDeleted, clear, reorder, repoint, reloadSelected, remember, carryTo, restore }
}

export type Tabs = ReturnType<typeof useTabs>

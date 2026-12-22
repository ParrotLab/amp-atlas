import { useEffect, useState } from 'react'
import { useToast } from '../components/Toast'
import { logCrumb } from '../utils/breadcrumb'
import { displayName } from '../utils/naming'
import { scaffoldFor, ScaffoldType } from '../utils/scaffold'
import type { AskToConfirm } from './useConfirm'
import type { Tabs } from './useTabs'

export type NamePrompt =
  | { kind: 'scaffold'; type: ScaffoldType }
  | { kind: 'file'; parentAbs?: string }      // parentAbs omitted (toolbar) => user must pick a location
  | { kind: 'folder'; parentAbs?: string }
  | { kind: 'rename'; absPath: string; isDir: boolean }

interface Options {
  rootPath: string
  tabs: Tabs
  ask: AskToConfirm
  /** Reload the tree and the draft's changes after files were touched. */
  onChanged: () => Promise<void>
}

const parentOf = (abs: string) => abs.replace(/\/[^/]+$/, '')
const nameOf = (abs: string) => abs.split('/').pop() || ''
// Exact name (spaces + capitalization preserved); .md is added on disk, hidden from the user.
const asMarkdown = (name: string) => `${name.trim().replace(/\.md$/i, '')}.md`

/** Creating, renaming, moving and deleting files and folders in the open draft. */
export function useFileActions({ rootPath, tabs, ask, onChanged }: Options) {
  const { showToast } = useToast()
  const [prompt, setPrompt] = useState<NamePrompt | null>(null)
  const [createFolders, setCreateFolders] = useState<string[]>([])
  const [moving, setMoving] = useState<{ from: string; folders: string[] } | null>(null)

  const inFolder = (folderRel: string) => (folderRel ? `${rootPath}/${folderRel}` : rootPath)

  /** Tell the user when a file step failed. True when it worked. */
  const worked = (res: { ok: boolean; error?: string }, fallback: string) => {
    if (!res.ok) showToast(res.error || fallback)
    return res.ok
  }

  // Load the destination-folder list whenever a file/folder create modal opens.
  useEffect(() => {
    if (!rootPath || (prompt?.kind !== 'file' && prompt?.kind !== 'folder')) return
    window.api.fs.listFolders(rootPath).then(r => setCreateFolders(r.ok ? r.folders : []))
  }, [prompt, rootPath])

  /** Claude finds a playbook or agent by the name inside it, so that has to follow a rename. */
  const followRename = async (from: string, to: string) => {
    const named = new RegExp(`^${rootPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/\\.claude/(?:skills/([^/]+)|agents/([^/]+)\\.md)$`)
    const [before, after] = [from, to].map(path => { const m = named.exec(path); return m?.[1] ?? m?.[2] })
    if (!before || !after || before === after) return
    const file = to.endsWith('.md') ? to : `${to}/SKILL.md`
    const { ok, content } = await window.api.fs.readFile(file)
    if (!ok || !content) return
    const next = content.replace(/^---\r?\n[\s\S]*?\r?\n---/, head =>
      head.replace(/^(name:[ \t]*["']?)([^\s"'#]+)/m, (line, start: string, name: string) => name === before ? start + after : line))
    if (next !== content) await window.api.fs.writeFile(file, next)
  }

  const relocate = async (from: string, to: string, failure: string) => {
    if (!worked(await window.api.fs.move(from, to), failure)) return
    await followRename(from, to)
    tabs.repoint(from, to)
    await onChanged()
  }

  const createScaffold = async (type: ScaffoldType, name: string) => {
    const { files } = scaffoldFor(type, name, new Date().toISOString().slice(0, 10))
    for (const f of files) {
      if (!worked(await window.api.fs.createFile(`${rootPath}/${f.path}`, f.content), "Couldn't create")) return
    }
    await onChanged()
    if (files[0]) tabs.open(`${rootPath}/${files[0].path}`)
  }

  const createFile = async (abs: string) => {
    if (!worked(await window.api.fs.createFile(abs, ''), "Couldn't create")) return
    await onChanged()
    tabs.open(abs)
  }

  /** The name (and folder) the user gave in the prompt. */
  const answerPrompt = async (name: string, folderRel: string) => {
    const p = prompt
    setPrompt(null)
    if (!p) return
    if (p.kind === 'scaffold') await createScaffold(p.type, name)
    else if (p.kind === 'file') await createFile(`${inFolder(folderRel)}/${asMarkdown(name)}`)
    else if (p.kind === 'folder') {
      if (worked(await window.api.fs.mkdir(`${inFolder(folderRel)}/${name.trim()}`), "Couldn't create")) await onChanged()
    } else {
      await relocate(p.absPath, `${parentOf(p.absPath)}/${p.isDir ? name.trim() : asMarkdown(name)}`, "Couldn't rename")
    }
  }

  /** Move into a folder, or with no folder ("Move to…" in the menu) ask for one. */
  const move = async (fromAbs: string, toFolderAbs: string) => {
    if (toFolderAbs) { await relocate(fromAbs, `${toFolderAbs}/${nameOf(fromAbs)}`, "Couldn't move"); return }
    const res = await window.api.fs.listFolders(rootPath)
    const fromRel = fromAbs.replace(rootPath + '/', '')
    const folders = (res.ok ? res.folders : []).filter(f => f !== fromRel && !f.startsWith(fromRel + '/'))
    setMoving({ from: fromAbs, folders })
  }
  const pickMoveFolder = async (folderRel: string) => {
    const from = moving?.from
    setMoving(null)
    if (from) await relocate(from, `${inFolder(folderRel)}/${nameOf(from)}`, "Couldn't move")
  }

  /** Rename the open file from the editable title in the viewer. */
  const renameOpenFile = async (newName: string) => {
    const from = tabs.selectedFile
    if (!from || !newName.trim().replace(/\.md$/i, '')) return
    const to = `${parentOf(from)}/${asMarkdown(newName)}`
    if (to !== from) await relocate(from, to, "Couldn't rename")
  }

  const doDelete = async (absPath: string) => {
    if (!worked(await window.api.fs.delete(absPath), "Couldn't delete")) return
    logCrumb(`deleted "${nameOf(absPath)}"`)
    tabs.closeDeleted(absPath)
    await onChanged()
  }
  const remove = (absPath: string) => ask({
    title: 'Delete this item?',
    message: `“${displayName(nameOf(absPath))}” will be removed. You can still get it back by discarding the draft.`,
    confirmLabel: 'Delete',
    danger: true,
    onConfirm: () => doDelete(absPath),
  })

  return {
    prompt, setPrompt, answerPrompt, createFolders,
    moving, move, pickMoveFolder, cancelMove: () => setMoving(null),
    renameOpenFile, remove,
  }
}

export type FileActions = ReturnType<typeof useFileActions>

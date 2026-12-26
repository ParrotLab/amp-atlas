import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ReadFrom } from '../../shared/planning/planning'
import { useToast } from '../components/Toast'
import type { OpenSystem } from '../hooks/useEverySystem'
import { useFileDocument } from '../hooks/useFileDocument'
import { workChanged } from '../hooks/useWork'
import { logCrumb } from '../utils/breadcrumb'
import { registerDraft } from '../utils/draftStore'
import { fileLink } from '../utils/links'
import { openVersion } from '../utils/openVersion'
import { changeFile } from './planWrite'

/** Drafts made here that don't change anything yet, by what they're for. Later, reading the system finds them. */
const started = new Map<string, ReadFrom>()

interface Item { key: string; title: string; system: OpenSystem; from: ReadFrom }

/**
 * One document of a project or breakthrough, and every change to the rest of it. Changes go into the
 * draft that already changes it, or into a new one that's made with the first change.
 */
export function usePlanDraft(item: Item, file: string | undefined, reload: (system: OpenSystem) => Promise<void>) {
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [, setMade] = useState(0)
  const making = useRef<Promise<ReadFrom | null> | null>(null)
  const before = useRef<Promise<unknown>>(Promise.resolve())
  const from = item.from.branch ? item.from : started.get(item.key) ?? item.from
  const doc = useFileDocument(file && `${from.folder}/${file}`, !from.branch)
  const now = useRef({ doc, from })
  useEffect(() => { now.current = { doc, from } })

  useEffect(() => { if (item.from.branch) started.delete(item.key) }, [item.from.branch, item.key])
  // It may have been deleted somewhere else since.
  useEffect(() => {
    const mine = started.get(item.key)
    if (mine) void window.api.fs.readDirectory(mine.folder).then(r => { if (!r.ok && started.delete(item.key)) setMade(n => n + 1) })
  }, [item.key])

  // Claude may be changing the same draft, so what it writes shows up here.
  const { system } = item
  const { folder, branch } = from
  useEffect(() => {
    if (!branch) return
    let soon: ReturnType<typeof setTimeout> | undefined
    void window.api.fs.watch(folder)
    const stop = window.api.fs.onChanged(paths => {
      if (!paths.some(p => p.startsWith(`${folder}/`) && p.endsWith('.md'))) return
      clearTimeout(soon)
      soon = setTimeout(() => { void now.current.doc.reconcile(); void reload(system) }, 1500)
    })
    return () => { clearTimeout(soon); stop(); void window.api.fs.unwatch() }
  }, [branch, folder, reload, system])

  const create = async (): Promise<ReadFrom | null> => {
    const name = `Update ${item.title}`.slice(0, 48).trim()
    const r = await window.api.drafts.create(system.folder, name)
    if (!r.ok || !r.branch || !r.folder) { showToast(`Couldn’t create a draft for this. ${r.error ?? ''}`); return null }
    logCrumb('created a draft from a Planning page')
    registerDraft(system.id, r.branch, name)
    const draft = { branch: r.branch, folder: r.folder }
    started.set(item.key, draft)
    setMade(n => n + 1)
    workChanged()
    return draft
  }

  /** The draft to write in. */
  const open = async (): Promise<ReadFrom | null> => {
    const there = now.current.from.branch ? now.current.from : started.get(item.key)
    if (there) return there
    making.current ??= create().finally(() => { making.current = null })
    return making.current
  }

  /** Change files one after the other. Stops at the first that doesn't work, and says why. */
  const change = (files: { path: string; edit: (source: string) => string | null }[]): Promise<boolean> => {
    const run = async () => {
      // What was just typed goes first, so this doesn't pass over it.
      await now.current.doc.flush()
      const draft = await open()
      if (!draft) return false
      let ok = true
      for (const { path, edit } of files) {
        const r = await changeFile(draft, path, edit)
        if (!r.ok) { showToast(r.error); ok = false; break }
      }
      await now.current.doc.reconcile()
      await reload(system)
      return ok
    }
    const turn = before.current.then(run, run)
    before.current = turn.catch(() => {})
    return turn
  }

  /** Show the draft with everything it changes, where it's sent for approval. */
  const review = async (path: string) => {
    await doc.flush()
    if (!from.branch) return
    const r = await openVersion({ id: system.id, folderPath: system.folder }, from.branch)
    if (!r.ok) { showToast(`Couldn’t open the draft. ${r.error ?? ''}`); return }
    void navigate(fileLink(system.id, path))
  }

  return { from, doc, open, change, review }
}
export type PlanDraft = ReturnType<typeof usePlanDraft>

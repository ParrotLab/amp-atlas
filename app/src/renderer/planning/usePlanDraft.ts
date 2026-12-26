import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { ReadFrom } from '../../shared/planning/planning'
import { useToast } from '../components/Toast'
import type { OpenSystem } from '../hooks/useEverySystem'
import { useFileDocument } from '../hooks/useFileDocument'
import { workChanged } from '../hooks/useWork'
import { logCrumb } from '../utils/breadcrumb'
import { humanize } from '../utils/draftName'
import { getDraft, registerDraft } from '../utils/draftStore'
import { fileLink } from '../utils/links'
import { openVersion } from '../utils/openVersion'
import type { AllWork, WorkItem } from '../utils/workItems'
import { changeFile } from './planWrite'

/** Drafts started here that don't change anything yet, by what they're for. Later, reading the system finds them. */
const started = new Map<string, ReadFrom[]>()
export const forgetStarted = (): void => { started.clear() }

interface Item { key: string; title: string; system: OpenSystem; from: ReadFrom }
export interface OpenDraft { branch: string; title: string; item: WorkItem | undefined }

/**
 * The version of a project or breakthrough that's on the page: the Live Version, which can only be read,
 * or one of this person's own drafts. Which draft is in the page's address, so going back works.
 */
export function useVersion<T extends Item>(live: T, mine: T[], work: AllWork) {
  const [params, setParams] = useSearchParams()
  const [, setGone] = useState(0)
  const versions = mine.filter(m => m.key === live.key)
  const fresh = (started.get(live.key) ?? []).filter(f => !versions.some(v => v.from.branch === f.branch))
  const all = [...versions, ...fresh.map(from => ({ ...live, from }))]
  const wanted = params.get('draft')
  // Something that isn't published yet is only in its draft.
  const shown = all.find(v => v.from.branch === wanted) ?? live

  // One that was just started may have been deleted somewhere else since.
  useEffect(() => {
    for (const { branch, folder } of started.get(live.key) ?? []) {
      void window.api.fs.readDirectory(folder).then(r => {
        if (r.ok) return
        started.set(live.key, (started.get(live.key) ?? []).filter(f => f.branch !== branch))
        setGone(n => n + 1)
      })
    }
  }, [live.key])

  const drafts = all.map(({ from }): OpenDraft => {
    const item = work.items.find(i => i.system.id === live.system.id && i.branch === from.branch)
    return { branch: from.branch!, title: item?.title ?? getDraft(live.system.id, from.branch!)?.title ?? humanize(from.branch!), item }
  })
  const show = (branch: string | null) => {
    const next = new URLSearchParams(params)
    if (branch) next.set('draft', branch)
    else next.delete('draft')
    setParams(next)
  }
  return {
    shown,
    /** The draft on the page. */
    current: drafts.find(d => d.branch === shown.from.branch) ?? null,
    /** The ones to keep going in. What's waiting for approval already isn't one of them. */
    open: drafts.filter(d => d.item?.number === undefined || d.item.state === 'changes'),
    /** False while it's only in a draft, so there's no Live Version to go back to. */
    published: !live.from.branch,
    show,
  }
}

/** Make a draft for a project or breakthrough. `fill` puts something in it first. */
export function useStartDraft() {
  const { showToast } = useToast()
  return async (system: OpenSystem, title: string, key: string | null, fill?: (draft: { branch: string; folder: string }) => Promise<unknown>) => {
    const r = await window.api.drafts.create(system.folder, title)
    if (!r.ok || !r.branch || !r.folder) { showToast(`Couldn’t create the draft. ${r.error ?? ''}`); return null }
    logCrumb('created a draft from a Planning page')
    const draft = { branch: r.branch, folder: r.folder }
    registerDraft(system.id, draft.branch, title)
    if (key) started.set(key, [draft, ...started.get(key) ?? []])
    await fill?.(draft)
    workChanged()
    return draft
  }
}

/** One document of the version on the page, and changes to the rest of it. The Live Version is never changed. */
export function usePlanDraft({ from, system }: Item, file: string | undefined, reload: (system: OpenSystem) => Promise<void>) {
  const { showToast } = useToast()
  const navigate = useNavigate()
  const before = useRef<Promise<unknown>>(Promise.resolve())
  const doc = useFileDocument(file && `${from.folder}/${file}`, !from.branch)
  const now = useRef(doc)
  useEffect(() => { now.current = doc })

  // Someone may be changing the same draft with their own Claude, so what it writes shows up here.
  const { folder, branch } = from
  useEffect(() => {
    if (!branch) return
    let soon: ReturnType<typeof setTimeout> | undefined
    void window.api.fs.watch(folder)
    const stop = window.api.fs.onChanged(paths => {
      if (!paths.some(p => p.startsWith(`${folder}/`) && p.endsWith('.md'))) return
      clearTimeout(soon)
      soon = setTimeout(() => { void now.current.reconcile(); void reload(system) }, 1500)
    })
    return () => { clearTimeout(soon); stop(); void window.api.fs.unwatch() }
  }, [branch, folder, reload, system])

  /** Change files one after the other. Stops at the first that doesn't work, and says why. */
  const change = (files: { path: string; edit: (source: string) => string | null }[]): Promise<boolean> => {
    const run = async () => {
      if (!branch) return false
      // What was just typed goes first, so this doesn't pass over it.
      await now.current.flush()
      let ok = true
      for (const { path, edit } of files) {
        const r = await changeFile(from, path, edit)
        if (!r.ok) { showToast(r.error); ok = false; break }
      }
      await now.current.reconcile()
      await reload(system)
      return ok
    }
    const turn = before.current.then(run, run)
    before.current = turn.catch(() => {})
    return turn
  }

  /** Go on in the editor, where all of the draft's files are. With `submit`, it asks who approves it right away. */
  const openEditor = async (path: string, submit = false) => {
    await doc.flush()
    if (!branch) return
    const r = await openVersion({ id: system.id, folderPath: system.folder }, branch)
    if (!r.ok) { showToast(`Couldn’t open the draft. ${r.error ?? ''}`); return }
    void navigate(`${fileLink(system.id, path)}${submit ? '&submit=1' : ''}`)
  }

  return { from, doc, change, openEditor }
}
export type PlanDraft = ReturnType<typeof usePlanDraft>

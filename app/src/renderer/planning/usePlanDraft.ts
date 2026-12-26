import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { PlanLink, ReadFrom } from '../../shared/planning/planning'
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
import { addLink, changeFile } from './planWrite'

/** What the address says when someone picked the Live Version over their draft. */
const LIVE = 'live'

/** Drafts started here that don't change anything yet, by what they're for. Later, reading the system finds them. */
const started = new Map<string, ReadFrom[]>()
export const forgetStarted = (): void => { started.clear() }

interface Item { key: string; title: string; system: OpenSystem; from: ReadFrom }
export interface OpenDraft { branch: string; from: ReadFrom; title: string; item: WorkItem | undefined }

/**
 * The version of a project or breakthrough that's on the page: this person's newest draft of it, or the Live Version
 * when they have none. Another choice is in the page's address, so going back works.
 */
export function useVersion<T extends Item>(live: T, mine: T[], work: AllWork) {
  const [params, setParams] = useSearchParams()
  const [, setGone] = useState(0)
  const versions = mine.filter(m => m.key === live.key)
  const fresh = (started.get(live.key) ?? []).filter(f => !versions.some(v => v.from.branch === f.branch))
  const all = [...fresh.map(from => ({ ...live, from })), ...versions]
  const wanted = params.get('draft')
  // Something that isn't published yet is only in its draft.
  const shown = all.find(v => v.from.branch === wanted) ?? (wanted === LIVE ? live : all[0] ?? live)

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
    return { branch: from.branch!, from, title: item?.title ?? getDraft(live.system.id, from.branch!)?.title ?? humanize(from.branch!), item }
  })
  const show = (branch: string | null) => {
    const next = new URLSearchParams(params)
    next.set('draft', branch ?? LIVE)
    setParams(next)
  }
  const current = drafts.find(d => d.branch === shown.from.branch) ?? null
  const open = drafts.filter(d => d.item?.number === undefined || d.item.state === 'changes')
  return {
    shown,
    /** The draft on the page. */
    current,
    drafts,
    /** The one to put something new in. What's waiting for approval already isn't one of them. */
    goOn: open.find(d => d === current) ?? open[0] ?? null,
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

/** One document of the version on the page, to read. `change` adds something to the draft on it, such as a link to another draft. */
export function usePlanDraft({ from, system }: Item, file: string | undefined, reload: (system: OpenSystem) => Promise<void>) {
  const { showToast } = useToast()
  const doc = useFileDocument(file && `${from.folder}/${file}`, true)
  const now = useRef(doc)
  useEffect(() => { now.current = doc })

  // Someone may be changing the draft in the editor or with their own Claude, so what's written shows up here.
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

  /** Change one file in a draft, and say why when that doesn't work. */
  const change = async (to: ReadFrom, path: string, edit: (source: string) => string | null): Promise<boolean> => {
    const r = await changeFile(to, path, edit)
    if (!r.ok) showToast(r.error)
    await now.current.reconcile()
    await reload(system)
    return r.ok
  }
  return { from, doc, change }
}
export type PlanDraft = ReturnType<typeof usePlanDraft>

/** Open a file of a draft in the editor. */
export function useOpenEditor() {
  const { showToast } = useToast()
  const navigate = useNavigate()
  return async (system: OpenSystem, branch: string, path: string) => {
    const r = await openVersion({ id: system.id, folderPath: system.folder }, branch)
    if (!r.ok) { showToast(`Couldn’t open the draft. ${r.error ?? ''}`); return }
    void navigate(fileLink(system.id, path))
  }
}

/** Add a link in the draft that's open, or in a new one. The Live Version is never changed. */
export function useAddLink() {
  const { showToast } = useToast()
  const start = useStartDraft()
  return async (link: PlanLink, { item, version, path, change, fill }: {
    item: Item & { links: PlanLink[] }; version: Pick<ReturnType<typeof useVersion>, 'goOn' | 'show'>; path: string
    change: PlanDraft['change']; fill?: Parameters<ReturnType<typeof useStartDraft>>[3]
  }): Promise<boolean> => {
    const to = version.goOn?.from ?? await start(item.system, `Link ${link.name}`.slice(0, 48), item.key, fill)
    if (!to?.branch || !await change(to, path, source => addLink(source || `# ${item.title}\n`, link, item.links))) return false
    version.show(to.branch)
    showToast('The link is in your draft. Everyone sees it once it’s approved.')
    return true
  }
}

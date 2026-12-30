import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Modal from '../components/Modal'
import { nameOf, type WholeCompany } from '../hooks/useEverySystem'
import { useOpenWork } from '../system/useOpenWork'
import { StatePill } from '../system/WorkRow'
import Pill from '../ui/Pill'
import { PersonShape } from '../ui/Shapes'
import { fileLink } from '../utils/links'
import { count, when } from '../utils/when'
import { placeOf, type AllWork, type PublishedItem, type WorkItem } from '../utils/workItems'
import { longDate, type ProjectDraft, type ProjectPlan } from './planItems'

function Row({ title, about, by, pill, at, action }: { title: string; about: string; by: string; pill: ReactNode; at: string; action?: ReactNode }) {
  return (
    <li className="plan-draft">
      <span className="row-text"><b>{title}</b><small>{about}</small></span>
      <span className="plan-named">{by && <><PersonShape name={by} size={24} />{by}</>}</span>
      <span className="plan-draft-state">{pill}<small>{at}</small></span>
      <span className="plan-draft-open">{action}</span>
    </li>
  )
}

function OpenRow({ item, file }: { item: WorkItem; file?: string }) {
  const open = useOpenWork()
  const review = item.number !== undefined && !item.mine
  return (
    <Row title={item.title} by={item.by} pill={<StatePill item={item} />}
      about={`${placeOf(item.system, item.subSystems)} · ${item.files ? count(item.files, 'file') : 'nothing changed yet'}`}
      at={item.changedAt ? `Changed ${when(item.changedAt)}` : ''}
      action={<>
        <Button size="sm" variant="outline" aria-label={`${review ? 'Review' : 'Open'} ${item.title}${review ? '' : ' in the editor'}`} title={review ? 'Read what changed, comment on it, and approve it or ask for changes' : 'Read it and keep writing, here in Atlas'} onClick={() => void open(item, file)}>{review ? 'Review' : 'Open in editor'}</Button>
        {item.url && <Button size="sm" variant="ghost" aria-label={`Open ${item.title} in GitHub`} title="See its pull request on github.com: every line that changed, the checks and all comments" onClick={() => window.open(item.url)}>Open in GitHub</Button>}
      </>} />
  )
}

function PublishedRow({ item }: { item: PublishedItem }) {
  const navigate = useNavigate()
  // The work itself is more useful to see than the project's own notes about it.
  const file = item.files.find(f => !/\/drafts\/[^/]+\.md$/.test(f)) ?? item.files[0]
  return (
    <Row title={item.title} by={item.by} pill={<Pill tone="good">Published</Pill>} about={placeOf(item.system, item.subSystems)} at={when(item.at)}
      action={file && <Button size="sm" variant="outline" aria-label={`Open ${item.title}`} title="Read the published version. To change it, make edits in a new draft" onClick={() => void navigate(fileLink(item.system.id, file))}>Open</Button>} />
  )
}

/** One that isn't in progress here. GitHub knows whether it was published. */
function LinkedRow({ draft: { link, system }, work, whole }: { draft: Extract<ProjectDraft, { kind: 'linked' }>; work: AllWork; whole: WholeCompany }) {
  const [found, setFound] = useState<Awaited<ReturnType<Window['api']['git']['publishedDraft']>>['published'] | undefined>()
  useEffect(() => {
    let gone = false
    window.api.git.publishedDraft(system.folder, link.branch).then(r => { if (!gone) setFound(r.published) }, () => { if (!gone) setFound(null) })
    return () => { gone = true }
  }, [system.folder, link.branch])
  const published = found && work.published.find(p => p.system.id === system.id && p.title === found.title)
  if (published) return <PublishedRow item={{ ...published, title: link.title }} />
  const by = nameOf(whole.people, found?.by ?? link.by ?? '')
  return (
    <Row title={link.title} by={by} about={system.name} pill={found === undefined ? null : found ? <Pill tone="good">Published</Pill> : <Pill>Not sent yet</Pill>}
      at={found ? when(found.at) : link.started ? `Started ${longDate(link.started)}` : ''} />
  )
}

/** The record of a project's work: every draft that's part of it. */
export default function DraftsCard({ drafts, project, work, whole, onLink, onStart }: { drafts: ProjectDraft[]; project: ProjectPlan; work: AllWork; whole: WholeCompany; onLink?: () => void; onStart?: () => void }) {
  const [all, setAll] = useState(false)
  const shown = all ? drafts : drafts.slice(0, 8)
  return (
    <section className="card plan-drafts" aria-label="Drafts">
      <div className="plan-drafts-head">
        <div><h2>Drafts</h2><p>The work on this project, newest first</p></div>
        {onLink && <Button variant="outline" onClick={onLink}>Link a draft</Button>}
        {onStart && <Button variant="outline" onClick={onStart}>Start another draft</Button>}
      </div>
      {!drafts.length && <p className="card-empty">No work yet. Start a draft, or link one that’s already going.</p>}
      <ul>
        {shown.map(d => d.kind === 'open' ? <OpenRow key={d.key} item={d.item} file={d.item.system.id === project.system.id ? project.open : undefined} /> : d.kind === 'published' ? <PublishedRow key={d.key} item={d.item} /> : <LinkedRow key={d.key} draft={d} work={work} whole={whole} />)}
      </ul>
      {drafts.length > shown.length && <button type="button" className="quiet-link" onClick={() => setAll(true)}>Show {drafts.length - shown.length} more</button>}
    </section>
  )
}

/** Choose a draft that's already going, to make it part of a project. */
export function LinkDraft({ items, onLink, onClose }: { items: WorkItem[]; onLink: (item: WorkItem) => Promise<boolean>; onClose: () => void }) {
  const [chosen, setChosen] = useState('')
  const [saving, setSaving] = useState(false)
  const item = items.find(i => i.key === chosen)
  const save = async () => {
    if (!item || saving) return
    setSaving(true)
    const ok = await onLink(item)
    setSaving(false)
    if (ok) onClose()
  }
  return (
    <Modal
      isOpen onClose={onClose} maxWidth={540} title="Link a draft" subtitle="It shows up on this project, and stays there after it’s published."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!item || saving} onClick={() => void save()}>{saving ? 'Linking…' : 'Link it'}</Button></>}
    >
      {!items.length && <p className="card-empty">There are no other drafts in progress in the systems you can open.</p>}
      <div className="plan-choose" role="radiogroup" aria-label="Drafts">
        {items.map(i => (
          <label key={i.key}>
            <input type="radio" name="draft" checked={i.key === chosen} onChange={() => setChosen(i.key)} />
            <span className="row-text"><b>{i.title}</b><small>{placeOf(i.system, i.subSystems)} · {i.by}</small></span>
            <StatePill item={i} />
          </label>
        ))}
      </div>
    </Modal>
  )
}

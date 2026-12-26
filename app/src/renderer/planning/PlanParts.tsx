import { useEffect, useState, type ReactNode } from 'react'
import type { PlanLink } from '../../shared/planning/planning'
import Button from '../components/Button'
import Input from '../components/Input'
import { copyText } from '../hooks/useCopy'
import { nameOf, type WholeCompany } from '../hooks/useEverySystem'
import Card from '../ui/Card'
import { PersonShape, SystemShape } from '../ui/Shapes'
import { fileLink } from '../utils/links'
import { useOpenWork } from '../system/useOpenWork'
import { useNavigate } from 'react-router-dom'
import { longDate, type Brief, type PlanPlace } from './planItems'
import './Planning.css'

/** The systems something belongs to, as their icons. */
export const PlaceShapes = ({ places, size = 26 }: { places: PlanPlace[]; size?: number }) => (
  <span className="plan-places">{places.flatMap(p => p.open ? [<SystemShape key={p.name} color={p.open.color} icon={p.open.icon} size={size} label={p.name} />] : [])}</span>
)

/** Owners as their initials, with their names for anyone who can't tell from one letter. */
export const OwnerShapes = ({ owners }: { owners: string[] }) => owners.length
  ? <span className="plan-owners">{owners.map(o => <PersonShape key={o} name={o} size={24} />)}</span>
  : <span className="plan-none">No owner</span>

export const NotSet = () => <span className="plan-none">Not set yet</span>

/** What the files say about it. It's only for reading, so clicking one says where to change it. */
export function PropertiesCard({ inDraft, rows, children }: { inDraft: boolean; rows: { name: string; value: ReactNode }[]; children?: ReactNode }) {
  const [told, setTold] = useState<string | null>(null)
  const hint = inDraft ? 'Open your draft in the editor to change this' : 'Make edits in a draft'
  return (
    <Card title="Properties">
      <dl className="plan-properties">
        {rows.map(({ name, value }) => (
          <div key={name} className={`plan-property${told === name ? ' told' : ''}`} onClick={() => setTold(name)} onMouseLeave={() => setTold(null)}>
            <dt>{name}</dt>
            <dd>{value || <NotSet />}{told === name ? <span className="plan-property-hint" role="status">{hint}</span> : <span className="plan-property-hint" aria-hidden="true">{hint}</span>}</dd>
          </div>
        ))}
      </dl>
      {children}
    </Card>
  )
}

const initials = (name: string): string => name.replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '•'
const siteOf = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } }

/** Links to anything outside the system: a dashboard, a thread, a doc. */
export function LinksCard({ links, onAdd }: { links: PlanLink[]; onAdd: (link: PlanLink) => Promise<boolean> }) {
  const [adding, setAdding] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const valid = /^https:\/\/\S+\.\S+$/.test(url.trim())
  const save = async () => {
    if (!valid || saving) return
    setSaving(true)
    const ok = await onAdd({ name: name.trim() || siteOf(url.trim()), url: url.trim() })
    setSaving(false)
    if (ok) { setAdding(false); setName(''); setUrl('') }
  }
  return (
    <Card title="Links" action={!adding && <button type="button" className="plan-text-button" onClick={() => setAdding(true)}>Add</button>}>
      {!links.length && !adding && <p className="card-empty">Dashboards, threads and docs people need for this.</p>}
      <ul className="plan-links">
        {links.map((l, i) => (
          <li key={`${l.url} ${i}`}>
            <a href={l.url} onClick={e => { e.preventDefault(); window.open(l.url) }}><i aria-hidden="true">{initials(l.name)}</i><span><b>{l.name}</b><small>{siteOf(l.url)}</small></span></a>
          </li>
        ))}
      </ul>
      {adding && (
        <form className="plan-link-form" onSubmit={e => { e.preventDefault(); void save() }}>
          <Input autoFocus aria-label="Web address" placeholder="https://" value={url} onChange={e => setUrl(e.target.value)} />
          <Input aria-label="What it is" placeholder="What it is, like Sales dashboard" value={name} onChange={e => setName(e.target.value)} />
          <span><Button size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button><Button size="sm" variant="primary" type="submit" disabled={!valid || saving}>{saving ? 'Adding…' : 'Add link'}</Button></span>
        </form>
      )}
    </Card>
  )
}

/** Open a brief in the editor, or its draft while it's still one. */
export function useOpenBrief() {
  const navigate = useNavigate()
  const openWork = useOpenWork()
  return (brief: Brief) => { if (brief.item) void openWork(brief.item); else void navigate(fileLink(brief.system.id, brief.path)) }
}

/** The leadership briefs that mention this. Left out when there are none, or the person isn't an admin. */
export function BriefsCard({ briefs }: { briefs: Brief[] }) {
  const open = useOpenBrief()
  if (!briefs.length) return null
  return (
    <Card title="Leadership briefs">
      <ul className="plan-links">
        {briefs.slice(0, 5).map(b => <li key={b.path}><button type="button" className="plan-link" onClick={() => open(b)}><i aria-hidden="true">{Number(b.date.slice(8))}</i><span><b>{longDate(b.date)} brief</b></span></button></li>)}
      </ul>
    </Card>
  )
}

/** Copies what Claude needs to work on this, and shows what was copied. */
export function CopyForClaude({ text }: { text: () => Promise<string> }) {
  const [copied, setCopied] = useState<{ text: string; ok: boolean } | null>(null)
  useEffect(() => {
    if (!copied) return
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setCopied(null) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [copied])
  const copy = async () => { const said = await text(); setCopied({ text: said, ok: await copyText(said) }) }
  return (
    <span className="plan-copy">
      <Button variant="outline" onClick={() => void copy()}>Copy for Claude</Button>
      {copied && (
        <span className="plan-copied" role="status">
          <span className="plan-copied-head"><b>{copied.ok ? 'Copied. Paste it into Claude.' : 'Atlas couldn’t copy this. Select it and copy it yourself.'}</b><button type="button" className="quiet-link" onClick={() => setCopied(null)}>Close</button></span>
          <pre>{copied.text}</pre>
        </span>
      )}
    </span>
  )
}

/** The systems something is for. */
export const Systems = ({ places }: { places: PlanPlace[] }) => <>{places.length
  ? places.map(p => <span key={p.name} className="plan-named">{p.open && <SystemShape color={p.open.color} icon={p.open.icon} size={24} />}{p.name}</span>)
  : 'The whole company'}</>

export const Owners = ({ whole, owners }: { whole: WholeCompany; owners: string[] }) => <>{owners.length
  ? owners.map(o => <span key={o} className="plan-named"><PersonShape name={nameOf(whole.people, o)} size={24} />{nameOf(whole.people, o)}</span>)
  : <NotSet />}</>

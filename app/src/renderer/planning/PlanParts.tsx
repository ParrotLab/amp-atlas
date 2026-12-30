import { useEffect, useState, type ReactNode } from 'react'
import type { PlanLink } from '../../shared/planning/planning'
import Button from '../components/Button'
import Input from '../components/Input'
import Select from '../components/Select'
import { copyText } from '../hooks/useCopy'
import { nameOf, type WholeCompany } from '../hooks/useEverySystem'
import Card from '../ui/Card'
import { PersonShape, SystemShape } from '../ui/Shapes'
import { fileLink } from '../utils/links'
import { useOpenWork } from '../system/useOpenWork'
import { useNavigate } from 'react-router-dom'
import { dates } from '../utils/metrics'
import { longDate, type Brief, type BreakthroughPlan, type PlanPlace } from './planItems'
import './Planning.css'

/** The systems something belongs to, as their icons. */
export const PlaceShapes = ({ places, size = 26 }: { places: PlanPlace[]; size?: number }) => (
  <span className="plan-places">{places.flatMap(p => p.open ? [<SystemShape key={p.name} color={p.open.color} icon={p.open.icon} size={size} label={p.name} />] : [])}</span>
)

/** Owners as their initials, with their names for anyone who can't tell from one letter. */
export const OwnerShapes = ({ owners }: { owners: string[] }) => owners.length
  ? <span className="plan-owners">{owners.map(o => <PersonShape key={o} name={o} size={24} />)}</span>
  : <span className="plan-none">No owner</span>

/** A few ways to look at the same thing, with one chosen. */
export function Segments<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return <span className="plan-segments" role="group" aria-label={label}>{options.map(o => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}</span>
}

export const NotSet = () => <span className="plan-none">Not set yet</span>

/** How a property is changed on the page. `value` is what the file says. */
export interface PropertyEdit { key: string; value: string; type?: 'text' | 'date' | 'long'; options?: string[]; labels?: Record<string, string>; required?: boolean; hint?: string }
export interface PropertyLine { name: string; value: ReactNode; edit?: PropertyEdit }

/** One property to type in. It's saved when the person leaves it, or presses Enter. */
function PropertyInput({ name, edit: { key, value, type = 'text', options, labels, required, hint }, onSet }: { name: string; edit: PropertyEdit; onSet: (key: string, value: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  if (options) return <Select label={name} value={value} required={required} placeholder="Not set yet" labels={labels} options={!value || options.includes(value) ? options : [value, ...options]} onChange={v => { if (v !== value) onSet(key, v) }} />
  const shared = {
    'aria-label': name, title: hint, placeholder: type === 'date' ? undefined : hint, value: typed ?? value,
    onBlur: () => { if (typed !== null && typed.trim() !== value) onSet(key, typed.trim()); setTyped(null) },
  }
  return type === 'long'
    ? <textarea className="plan-input" rows={3} {...shared} onChange={e => setTyped(e.target.value)} />
    : <input className="plan-input" type={type} {...shared} onChange={e => setTyped(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setTyped(null) }} />
}

/** Properties under each other. In a person's own draft each line can be changed. In the Live Version, clicking one says how. */
export function PropertyRows({ rows, onSet }: { rows: PropertyLine[]; onSet?: (key: string, value: string) => void }) {
  const [told, setTold] = useState<string | null>(null)
  const hint = 'Press “Make edits” to change this'
  return (
    <dl className={`plan-properties${onSet ? ' editing' : ''}`}>
      {rows.map(({ name, value, edit }) => onSet && edit ? (
        <div key={name} className="plan-property"><dt>{name}</dt><dd><PropertyInput name={name} edit={edit} onSet={onSet} /></dd></div>
      ) : (
        <div key={name} className={`plan-property${told === name ? ' told' : ''}`} onClick={() => { if (!onSet) setTold(name) }} onMouseLeave={() => setTold(null)}>
          <dt>{name}</dt>
          <dd>{value || <NotSet />}{!onSet && (told === name ? <span className="plan-property-hint" role="status">{hint}</span> : <span className="plan-property-hint" aria-hidden="true">{hint}</span>)}</dd>
        </div>
      ))}
    </dl>
  )
}

/** What the files say about a project or a breakthrough. */
export const PropertiesCard = ({ children, ...rows }: Parameters<typeof PropertyRows>[0] & { children?: ReactNode }) => <Card title="Properties"><PropertyRows {...rows} />{children}</Card>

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

/** Where a breakthrough's number comes from, and from when it is. */
export function NumberSource({ b }: { b: BreakthroughPlan }) {
  if (b.question) return null
  if (!b.metric) return <small className="plan-source">{b.now ? 'Typed by hand' : 'Nothing measures this yet'}</small>
  if (!b.live) return <small className="plan-source">Typed by hand. Atlas can’t read {b.metric}</small>
  const { summary: { value, window, state }, system } = b.live
  return <small className="plan-source">{value === null ? `Waiting for the first number from ${system.name}` : `Live from ${system.name}${window ? `, ${dates(window)}` : ''}${state === 'old' ? '. This number is old' : ''}`}</small>
}

/** The systems something is for. */
export const Systems = ({ places }: { places: PlanPlace[] }) => <>{places.length
  ? places.map(p => <span key={p.name} className="plan-named">{p.open && <SystemShape color={p.open.color} icon={p.open.icon} size={24} />}{p.name}</span>)
  : 'The whole company'}</>

export const Owners = ({ whole, owners }: { whole: WholeCompany; owners: string[] }) => <>{owners.length
  ? owners.map(o => <span key={o} className="plan-named"><PersonShape name={nameOf(whole.people, o)} size={24} />{nameOf(whole.people, o)}</span>)
  : <NotSet />}</>

import { useEffect, useState, type ReactNode } from 'react'
import { WHOLE_COMPANY, writeLink, type PlanLink, type ReadFrom } from '../../shared/planning/planning'
import Button from '../components/Button'
import Input from '../components/Input'
import { SparkleIcon } from '../components/SystemIcons'
import { useToast } from '../components/Toast'
import { nameOf, type WholeCompany } from '../hooks/useEverySystem'
import { useAskClaude } from '../system/useAskClaude'
import Card from '../ui/Card'
import { PersonShape, SystemShape } from '../ui/Shapes'
import { fileLink } from '../utils/links'
import { useOpenWork } from '../system/useOpenWork'
import { useNavigate } from 'react-router-dom'
import type { WorkItem } from '../utils/workItems'
import { longDate, ownerNames, type Brief, type PlanPlace } from './planItems'
import './Planning.css'

/** The systems something belongs to, as their icons. */
export const PlaceShapes = ({ places, size = 26 }: { places: PlanPlace[]; size?: number }) => (
  <span className="plan-places">{places.flatMap(p => p.open ? [<SystemShape key={p.name} color={p.open.color} icon={p.open.icon} size={size} label={p.name} />] : [])}</span>
)

/** Owners as their initials, with their names for anyone who can't tell from one letter. */
export const OwnerShapes = ({ owners }: { owners: string[] }) => owners.length
  ? <span className="plan-owners">{owners.map(o => <PersonShape key={o} name={o} size={24} />)}</span>
  : <span className="plan-none">No owner</span>

/** A choice from a short list, shown as what's chosen now. With `many`, it stays open and more than one can be ticked. */
export function Pick({ label, options, chosen, many, onPick, children }: {
  label: string; options: string[]; chosen: string[]; many?: boolean; onPick: (chosen: string[]) => void; children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  // Several ticks are one change, saved when the list closes.
  const [ticked, setTicked] = useState(chosen)
  const show = () => { setTicked(chosen); setOpen(true) }
  const close = () => {
    setOpen(false)
    if (many && ticked.join('\n') !== chosen.join('\n')) onPick(ticked)
  }
  return (
    <span className="plan-pick" onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); close() } }}>
      <button type="button" className="plan-pick-value" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${chosen.join(', ') || 'not set yet'}`} onClick={open ? close : show}>{children}</button>
      {open && (
        <>
          <span className="plan-pick-away" onClick={close} />
          <span className="plan-pick-menu" role="listbox" aria-label={label} aria-multiselectable={many}>
            {options.map(o => {
              const on = (many ? ticked : chosen).includes(o)
              return (
                <button key={o} type="button" role="option" aria-selected={on} onClick={() => {
                  if (many) setTicked(on ? ticked.filter(t => t !== o) : [...ticked, o])
                  else { setOpen(false); onPick(on ? [] : [o]) }
                }}><span>{o}</span>{on && <i aria-hidden="true">✓</i>}</button>
              )
            })}
            {!options.length && <small>Nothing to choose from yet.</small>}
          </span>
        </>
      )}
    </span>
  )
}

/** A date that saves once the person is done with it, not on every key. */
export function DateProperty({ label, value, onChange }: { label: string; value: string | null; onChange: (value: string | null) => void }) {
  const [editing, setEditing] = useState<string | null>(null)
  if (editing === null) return <button type="button" className="plan-pick-value" aria-label={`${label}: ${value ? longDate(value) : 'not set yet'}`} onClick={() => setEditing(value ?? '')}>{value ? longDate(value) : <NotSet />}</button>
  const done = () => { setEditing(null); if (editing !== (value ?? '')) onChange(editing || null) }
  return <input autoFocus type="date" className="plan-date" aria-label={label} value={editing} onChange={e => setEditing(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') done(); if (e.key === 'Escape') setEditing(null) }} />
}

export const NotSet = () => <span className="plan-none">Not set yet</span>
export const Property = ({ name, children }: { name: string; children: ReactNode }) => <div className="plan-property"><dt>{name}</dt><dd>{children}</dd></div>

const initials = (name: string): string => name.replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '•'
const siteOf = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } }

/** Links to anything outside the system: a dashboard, a thread, a doc. */
export function LinksCard({ links, onChange }: { links: PlanLink[]; onChange: (links: string[]) => void }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const valid = /^https:\/\/\S+\.\S+$/.test(url.trim())
  const save = () => {
    if (!valid) return
    onChange([...links.map(writeLink), writeLink({ name: name.trim() || siteOf(url.trim()), url: url.trim() })])
    setAdding(false); setName(''); setUrl('')
  }
  return (
    <Card title="Links" action={!adding && <button type="button" className="plan-text-button" onClick={() => setAdding(true)}>Add</button>}>
      {!links.length && !adding && <p className="card-empty">Dashboards, threads and docs people need for this.</p>}
      <ul className="plan-links">
        {links.map((l, i) => (
          <li key={`${l.url} ${i}`}>
            <a href={l.url} onClick={e => { e.preventDefault(); window.open(l.url) }}><i aria-hidden="true">{initials(l.name)}</i><span><b>{l.name}</b><small>{siteOf(l.url)}</small></span></a>
            <button type="button" aria-label={`Remove ${l.name}`} title="Remove" onClick={() => onChange(links.filter((_, n) => n !== i).map(writeLink))}>✕</button>
          </li>
        ))}
      </ul>
      {adding && (
        <form className="plan-link-form" onSubmit={e => { e.preventDefault(); save() }}>
          <Input autoFocus aria-label="Web address" placeholder="https://" value={url} onChange={e => setUrl(e.target.value)} />
          <Input aria-label="What it is" placeholder="What it is, like Sales dashboard" value={name} onChange={e => setName(e.target.value)} />
          <span><Button size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button><Button size="sm" variant="primary" type="submit" disabled={!valid}>Add link</Button></span>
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

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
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
      <Button variant="primary" onClick={() => void copy()}>Copy for Claude</Button>
      {copied && (
        <span className="plan-copied" role="status">
          <span className="plan-copied-head"><b>{copied.ok ? 'Copied. Paste it into Claude.' : 'Atlas couldn’t copy this. Select it and copy it yourself.'}</b><button type="button" className="quiet-link" onClick={() => setCopied(null)}>Close</button></span>
          <pre>{copied.text}</pre>
        </span>
      )}
    </span>
  )
}

export function useCopy() {
  const { showToast } = useToast()
  return async (text: string, done: string) => { showToast(await copyText(text) ? done : 'Atlas couldn’t copy this. Try again.') }
}

/** Ask the person's own Claude for a change. It works in their draft, so what it changes shows up here. */
export function AskForChange({ about, home, onDraft, context }: { about: string; home: string; onDraft: () => Promise<string | null>; context: () => Promise<string> }) {
  const ask = useAskClaude()
  const [text, setText] = useState('')
  const [opening, setOpening] = useState(false)
  const send = async () => {
    const request = text.trim()
    if (!request || opening) return
    setOpening(true)
    // Without the Claude app there's nothing to open, so no draft is made for it either.
    const { desktop } = await window.api.claude.installed()
    const folder = desktop ? await onDraft() : home
    if (folder !== null) await ask(folder, 'desktop', `${request}\n\n${await context()}`)
    setOpening(false)
    if (folder && desktop) setText('')
  }
  return (
    <form className="plan-ask" onSubmit={e => { e.preventDefault(); void send() }}>
      <SparkleIcon size={16} />
      <input aria-label={`Ask Claude to change ${about}`} placeholder={`Ask Claude to change ${about}`} maxLength={2000} value={text} onChange={e => setText(e.target.value)} />
      <Button variant="primary" type="submit" disabled={!text.trim() || opening}>{opening ? 'Opening…' : 'Ask'}</Button>
    </form>
  )
}

/** A short text that saves once the person is done with it. */
export function TextProperty({ label, value, placeholder, onChange }: { label: string; value: string | null; placeholder?: string; onChange: (value: string | null) => void }) {
  const [editing, setEditing] = useState<string | null>(null)
  if (editing === null) return <button type="button" className="plan-pick-value" aria-label={`${label}: ${value ?? 'not set yet'}`} onClick={() => setEditing(value ?? '')}>{value ?? <NotSet />}</button>
  const done = () => { setEditing(null); if (editing.trim() !== (value ?? '')) onChange(editing.trim() || null) }
  return <input autoFocus className="plan-date" aria-label={label} placeholder={placeholder} maxLength={200} value={editing} onChange={e => setEditing(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') done(); if (e.key === 'Escape') setEditing(null) }} />
}

const EVERYONE = 'The whole company'

/** The systems something is for. */
export function SystemsProperty({ whole, places, onChange }: { whole: WholeCompany; places: PlanPlace[]; onChange: (systems: string[]) => void }) {
  const names = [...new Set([...whole.systems.map(s => s.name), ...places.map(p => p.name)])]
  return (
    <Pick label="System" many options={[EVERYONE, ...names]} chosen={places.length ? places.map(p => p.name) : [EVERYONE]} onPick={picked => {
      const chosen = picked.filter(p => p !== EVERYONE)
      // Choosing a system after “the whole company” means that system, and the other way around.
      const all = !chosen.length || (picked.includes(EVERYONE) && places.length > 0)
      onChange(all ? [WHOLE_COMPANY] : chosen.map(name => whole.systems.find(s => s.name === name)?.companyId ?? name))
    }}>
      {places.length ? places.map(p => <span key={p.name} className="plan-named">{p.open && <SystemShape color={p.open.color} icon={p.open.icon} size={24} />}{p.name}</span>) : EVERYONE}
    </Pick>
  )
}

export function OwnersProperty({ whole, owners, onChange }: { whole: WholeCompany; owners: string[]; onChange: (owners: string[]) => void }) {
  return (
    <Pick label="Owners" many options={ownerNames(whole, owners)} chosen={owners} onPick={onChange}>
      {owners.length ? owners.map(o => <span key={o} className="plan-named"><PersonShape name={nameOf(whole.people, o)} size={24} />{nameOf(whole.people, o)}</span>) : <NotSet />}
    </Pick>
  )
}

/** Where the changes on this page are, or how to start changing it. */
export function DraftNote({ item, from, onEdit, onReview }: { item: WorkItem | undefined; from: ReadFrom; onEdit?: () => void; onReview: () => void }) {
  if (!from.branch) return onEdit ? <p className="plan-draft-note">This is the Live Version. <button type="button" className="quiet-link" onClick={onEdit}>Edit</button></p> : null
  const sent = item?.number !== undefined
  return (
    <p className="plan-draft-note" role="status">
      {sent ? 'Your changes are waiting for approval.' : 'Your changes are saved in your draft. Everyone else sees them once they’re approved.'}{' '}
      <button type="button" className="quiet-link" onClick={onReview}>{sent ? 'Open it' : 'Review and send for approval'}</button>
    </p>
  )
}

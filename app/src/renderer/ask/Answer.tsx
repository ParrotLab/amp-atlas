import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { ChatBars, ChatMessage, ChatProposal, ChatSource } from '../../shared/api/ask'
import Button from '../components/Button'
import { useToast } from '../components/Toast'
import type { OpenSystem } from '../hooks/useEverySystem'
import Markdown from '../ui/Markdown'
import { logCrumb } from '../utils/breadcrumb'
import { fileLink, mapLink, subSystemLink, systemLink } from '../utils/links'
import { amount } from '../utils/metrics'
import { count } from '../utils/when'
import { makeDraft } from './makeDraft'

const PAGES: Record<Extract<ChatSource, { kind: 'page' }>['page'], string> = { scorecard: '/scorecard', costs: '/operations/cost', 'action-log': '/operations/log' }

/** Where a source opens, or null when it's in a system this person doesn't have on this computer. */
function linkTo(source: ChatSource, systems: OpenSystem[]): string | null {
  if (source.kind === 'run') return `/operations/runs/${encodeURIComponent(source.run)}`
  if (source.kind === 'inbox') return `/inbox/${encodeURIComponent(source.item)}`
  if (source.kind === 'page') return PAGES[source.page] ?? null
  const system = systems.find(s => s.companyId === source.system)
  if (!system) return null
  if (source.kind === 'file') return fileLink(system.id, source.path)
  if (source.kind === 'system') return systemLink(system.id)
  const subSystem = system.metrics?.kpis.find(k => k.metric === source.metric)?.subSystem
  return subSystem ? subSystemLink(system.id, subSystem, 'metrics') : mapLink(system.id)
}

function Bars({ title, unit, rows }: ChatBars) {
  const most = Math.max(...rows.map(r => Math.abs(r.value)), 0)
  return (
    <figure className="ask-bars">
      <figcaption>{title}</figcaption>
      {rows.map(r => (
        <div key={r.name}>
          <span>{r.name}</span>
          <span className="ask-bar" aria-hidden="true"><i style={{ width: most ? `${Math.abs(r.value) / most * 100}%` : 0 }} /></span>
          <b>{amount(r.value, unit)}</b>
        </div>
      ))}
    </figure>
  )
}

function Proposal({ proposal, systems, onOpened }: { proposal: ChatProposal; systems: OpenSystem[]; onOpened: () => void }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [working, setWorking] = useState(false)
  const system = systems.find(s => s.companyId === proposal.system)

  const open = async () => {
    if (!system) return
    setWorking(true)
    const made = await makeDraft(system, proposal)
    setWorking(false)
    if (!made.ok) { showToast(made.error); return }
    logCrumb('opened a suggestion from Claude as a draft')
    onOpened()
    void navigate(fileLink(system.id, proposal.files[0].path))
    showToast('Claude’s changes are in a new draft. Look them over, then submit it for review.')
  }
  return (
    <section className="ask-proposal" aria-label={proposal.title}>
      <b>{proposal.title}</b>
      <p>{proposal.why}</p>
      <ul>{proposal.files.map(f => <li key={f.path}><code>{f.path}</code>{f.before === null && ' · new'}</li>)}</ul>
      {system
        ? <Button variant="primary" size="sm" disabled={working} onClick={() => void open()}>{working ? 'Making the draft…' : 'Open it as a draft'}</Button>
        : <small>You need this system on your computer to use this.</small>}
      <small>{count(proposal.files.length, 'file')}. Nothing changes until you open it, and nothing is live until it’s approved.</small>
    </section>
  )
}

/** One thing that was said, with what it's based on and what Claude suggests. The text says [1] for the first source. */
export default function Answer({ message, systems, onLeave }: { message: ChatMessage; systems: OpenSystem[]; onLeave: () => void }) {
  if (message.by === 'person') return <p className="ask-question">{message.text}</p>
  return (
    <article className="ask-answer">
      {message.text && <Markdown text={message.text} />}
      {message.error && <p className="ask-error" role="alert">{message.error}</p>}
      {message.bars.map((b, i) => <Bars key={i} {...b} />)}
      {message.proposals.map(p => <Proposal key={p.id} proposal={p} systems={systems} onOpened={onLeave} />)}
      {message.sources.length > 0
        ? (
          <div className="ask-sources" aria-label="Sources" role="group">
            <span>Sources</span>
            {message.sources.map((s, i) => {
              const to = linkTo(s, systems)
              const name = <>{i + 1} · {s.name}</>
              return to ? <Link key={i} to={to}>{name}</Link> : <span key={i} className="ask-source">{name}</span>
            })}
          </div>
        )
        : message.text && !message.error && <small className="ask-none">Claude didn’t say what this is based on, so check it before you rely on it.</small>}
    </article>
  )
}

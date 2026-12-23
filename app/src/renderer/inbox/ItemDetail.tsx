import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { InboxAction, InboxDetails, InboxItemDetail, Run } from '../../shared/api/types'
import Button from '../components/Button'
import ConfirmModal from '../components/ConfirmModal'
import { useToast } from '../components/Toast'
import { useCompanyNow } from '../hooks/useCompany'
import { usePlaces } from '../hooks/usePlaces'
import { serverChanged, useServer } from '../hooks/useServer'
import { stepsOf } from '../operations/stepsOf'
import Steps from '../operations/Steps'
import { useRunEvents } from '../operations/useRunEvents'
import Card from '../ui/Card'
import Markdown from '../ui/Markdown'
import Pill from '../ui/Pill'
import { MayBeOld, NoAnswerYet } from '../ui/ServerState'
import { AgentShape, PersonShape } from '../ui/Shapes'
import { jobLink } from '../utils/links'
import { ago } from '../utils/clock'
import { isOver, toolName } from '../utils/runWords'
import { count } from '../utils/when'
import ActionPreview, { canEdit, type Input } from './ActionPreview'
import Decided from './Decided'
import DetailHead from './DetailHead'
import DraftReview from './DraftReview'
import GitHubLink from './GitHubLink'
import { useDecide } from './useDecide'
import './Inbox.css'

type Of<T extends InboxDetails['type']> = Extract<InboxDetails, { type: T }>
interface Part<T extends InboxDetails['type']> {
  item: InboxItemDetail
  details: Of<T>
  run: Run | null
  onDecided: (said: string) => void
}

const Body = ({ text }: { text: string }) => text.trim() ? <Markdown text={text} /> : null

function Note({ label, hint, value, onChange, rows = 1 }: { label: string; hint?: string; value: string; onChange: (value: string) => void; rows?: number }) {
  return (
    <label className="note">
      <span>{label}</span>
      {rows > 1 ? <textarea className="input" rows={rows} placeholder={hint} value={value} onChange={e => onChange(e.target.value)} />
        : <input className="input" placeholder={hint} value={value} onChange={e => onChange(e.target.value)} />}
    </label>
  )
}

function ApproveAction({ item, details, onDecided }: Part<'approve_action'>) {
  const { showToast } = useToast()
  const { decide, sending } = useDecide(item, onDecided)
  const [note, setNote] = useState('')
  const [changes, setChanges] = useState<Input | null>(null)
  const open = item.actions.length > 0
  const editable = details.editable.filter(k => canEdit(details.input[k]))
  const sends = details.peopleReached > 0
  const edits = Object.fromEntries(Object.entries(changes ?? {})
    .map(([k, v]) => [k, Array.isArray(v) ? v.map(line => String(line).trim()).filter(Boolean) : v] as const)
    .filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(details.input[k])))
  const edited = Object.keys(edits).length > 0

  const sendBack = () => {
    if (!note.trim()) { showToast('Write a note first, so the agent knows what to do instead.'); return }
    void decide({ action: 'reject', text: note.trim() }, 'Sent back to the agent.')
  }
  return (
    <>
      {item.body.trim() && <div className="callout"><h2>Why the agent is asking</h2><Body text={item.body} /></div>}
      {details.adminBecause && <div className="callout gate"><h2>Only an admin can approve this</h2><p>{details.adminBecause}</p></div>}
      <ActionPreview input={{ ...details.input, ...changes }} original={details.input} editable={open && changes ? editable : []} onChange={(k, v) => setChanges(c => ({ ...c, [k]: v }))} />
      {open && (
        <>
          <Note label="Note to the agent (optional)" hint="For example: also mention the opening hours" value={note} onChange={setNote} />
          <div className="actions">
            {item.actions.includes('approve') && (
              <Button variant="primary" disabled={sending} onClick={() => void decide({ action: 'approve', ...(note.trim() && { text: note.trim() }), ...(edited && { edits }) }, 'Approved. The agent is carrying on.')}>
                {edited ? 'Approve with your changes' : sends ? 'Approve and send' : 'Approve'}
              </Button>
            )}
            {item.actions.includes('approve') && editable.length > 0 && (changes
              ? <Button disabled={sending} onClick={() => setChanges(null)}>Undo your changes</Button>
              : <Button disabled={sending} onClick={() => setChanges({})}>Edit first</Button>)}
            {item.actions.includes('reject') && <Button disabled={sending} onClick={sendBack}>Send back with a note</Button>}
          </div>
          <p className="fine">When you approve, the agent picks up where it left off, does exactly this, and reports back here.</p>
        </>
      )}
    </>
  )
}

function Question({ item, details, run, onDecided }: Part<'needs_input'>) {
  const { showToast } = useToast()
  const { decide, sending } = useDecide(item, onDecided)
  const [picked, setPicked] = useState('')
  const [own, setOwn] = useState('')
  const [stopping, setStopping] = useState(false)
  const admin = useCompanyNow()?.membership.person.role === 'admin'
  const answer = own.trim() || picked

  const stop = async () => {
    setStopping(false)
    const r = await window.api.server.ask('cancelRun', run!.id)
    if (!r.ok) { showToast(r.error); return }
    onDecided('Stopped the run.')
    serverChanged()
  }
  return (
    <>
      {details.question !== item.title && <p className="question">{details.question}</p>}
      <Body text={item.body} />
      {item.actions.includes('answer') && (
        <>
          {details.options.length > 0 && (
            <div className="options" role="radiogroup" aria-label={details.question}>
              {details.options.map(o => (
                <label key={o} className={!own.trim() && picked === o ? 'chosen' : ''}>
                  <input type="radio" name={`answer-${item.id}`} checked={!own.trim() && picked === o} onChange={() => { setPicked(o); setOwn('') }} />{o}
                </label>
              ))}
            </div>
          )}
          <Note label={details.options.length ? 'Or answer in your own words' : 'Your answer'} rows={3} value={own} onChange={setOwn} />
          <div className="actions">
            <Button variant="primary" disabled={!answer || sending} onClick={() => void decide({ action: 'answer', text: answer }, 'Sent your answer. The agent is carrying on.')}>{sending ? 'Sending…' : 'Send answer'}</Button>
            {admin && run && !isOver(run.status) && run.type === 'agent_session' && <span className="push"><Button onClick={() => setStopping(true)}>Stop this run</Button></span>}
          </div>
        </>
      )}
      <ConfirmModal isOpen={stopping} danger title="Stop this run?" message="The agent stops where it is, and this question goes away. What it already did stays done." confirmLabel="Stop it" onConfirm={() => void stop()} onCancel={() => setStopping(false)} />
    </>
  )
}

function TakeAction({ item, details, onDecided }: Part<'take_action'>) {
  const { decide, sending } = useDecide(item, onDecided)
  const [why, setWhy] = useState<string | null>(null)
  return (
    <>
      <div className="numbered"><Body text={item.body} /></div>
      {(details.url || details.clickupTask) && (
        <div className="actions">
          {details.url && <Button onClick={() => window.open(details.url!)}>{`Open ${details.linkName ?? new URL(details.url).hostname}`}</Button>}
          {details.clickupTask && <Button onClick={() => window.open(`https://app.clickup.com/t/${encodeURIComponent(details.clickupTask!)}`)}>Open the task in ClickUp</Button>}
        </div>
      )}
      {item.actions.length > 0 && (
        <>
          {why !== null && <Note label="Why can’t it be done?" rows={2} value={why} onChange={setWhy} />}
          <div className="actions">
            {why === null ? (
              <>
                {item.actions.includes('done') && <Button variant="primary" disabled={sending} onClick={() => void decide({ action: 'done' }, 'Marked as done.')}>{item.run ? 'Done, carry on' : 'Mark as done'}</Button>}
                {item.actions.includes('cannot') && <span className="push"><Button disabled={sending} onClick={() => setWhy('')}>I can’t do this</Button></span>}
              </>
            ) : (
              <>
                <Button variant="primary" disabled={!why.trim() || sending} onClick={() => void decide({ action: 'cannot', text: why.trim() }, 'Told whoever asked.')}>Send</Button>
                <Button variant="ghost" onClick={() => setWhy(null)}>Cancel</Button>
              </>
            )}
          </div>
        </>
      )}
    </>
  )
}

function AgentIssue({ item, details, onDecided }: Part<'agent_issue'>) {
  const { decide, sending } = useDecide(item, onDecided)
  const can = (action: InboxAction) => item.actions.includes(action)
  return (
    <>
      <div className="callout bad"><h2>What went wrong</h2><p>{details.error}</p></div>
      <Body text={item.body} />
      {details.job && <div className="row"><span className="row-text">Part of a planned job</span><Link className="quiet-link" to={item.system ? jobLink(item.system, details.job) : '/operations/jobs'}>See the job</Link></div>}
      {item.actions.length > 0 && (
        <>
          <div className="actions">
            {can('run_again') && <Button variant="primary" disabled={sending} onClick={() => void decide({ action: 'run_again' }, 'Started it again.')}>Run it again</Button>}
            {can('pause_agent') && <Button disabled={sending} onClick={() => void decide({ action: 'pause_agent' }, 'Paused the agent. It won’t start anything new.')}>Pause this agent</Button>}
            {can('resolve') && <span className="push"><Button disabled={sending} onClick={() => void decide({ action: 'resolve' }, 'Closed it.')}>Close without running it</Button></span>}
          </div>
          {can('pause_agent') && <p className="fine">Only admins see “Pause this agent”.</p>}
        </>
      )}
    </>
  )
}

function Notice({ item, details, onDecided }: Part<'notice'>) {
  const { decide, sending } = useDecide(item, onDecided)
  return (
    <>
      <Body text={item.body} />
      <div className="actions">
        {item.actions.includes('mark_read') && <Button variant="primary" disabled={sending} onClick={() => void decide({ action: 'mark_read' }, 'Marked as read.')}>Mark as read</Button>}
        {details.url && <Button onClick={() => window.open(details.url!)}>Open the link</Button>}
      </div>
    </>
  )
}

const FEW = 6
/** The last few things the agent did before it asked. Managers and admins only, like the rest of its run. */
function SoFar({ run }: { run: Run }) {
  const { events } = useRunEvents(run.id, !isOver(run.status))
  const steps = events && stepsOf(events)
  if (!steps?.length) return null
  return (
    <Card title="What happened so far" action={<Link className="quiet-link" to={`/operations/runs/${run.id}`}>Open the run</Link>}>
      <Steps steps={steps.slice(-FEW)} />
    </Card>
  )
}

/** One thing from the inbox, with whatever this person can do about it. */
export default function ItemDetail({ id, onDecided }: { id: string; onDecided: (said: string) => void }) {
  const loaded = useServer('inboxItem', [id], 20_000)
  const item = loaded.value
  const seesRuns = (useCompanyNow()?.membership.person.role ?? 'user') !== 'user'
  const run = useServer(item?.run && seesRuns ? 'run' : null, [item?.run ?? '']).value
  const places = usePlaces()
  if (!item) return <NoAnswerYet of={loaded} />

  const { details } = item
  if (details.type === 'review_draft') {
    const at = places.open(item.system)
    if (at) return <><MayBeOld of={loaded} /><DraftReview key={item.id} place={at} number={details.number} item={item} onDecided={onDecided} /></>
  }

  const part = { item, run, onDecided }
  const from = places.agent(item.system, item.from.id)
  const about: Record<InboxDetails['type'], () => ReactNode> = {
    review_draft: () => (
      <>
        <Body text={item.body} />
        <p className="card-empty">{item.system ? `Atlas can show this draft once ${places.name(item.system)} is on this computer.` : 'This changes your company’s settings. Atlas can’t open those drafts yet, so review it in your browser.'}</p>
        <div className="actions">
          {item.system ? <GitHubLink url={(details as Of<'review_draft'>).url} /> : <Button onClick={() => window.open((details as Of<'review_draft'>).url)}>Open it in your browser</Button>}
        </div>
      </>
    ),
    approve_action: () => <ApproveAction {...part} details={details as Of<'approve_action'>} />,
    needs_input: () => <Question {...part} details={details as Of<'needs_input'>} />,
    take_action: () => <TakeAction {...part} details={details as Of<'take_action'>} />,
    agent_issue: () => <AgentIssue {...part} details={details as Of<'agent_issue'>} />,
    notice: () => <Notice {...part} details={details as Of<'notice'>} />,
  }
  const lookOnly = item.status === 'open' && !item.actions.length && item.type !== 'notice'
  return (
    <>
      <MayBeOld of={loaded} />
      <section className="card detail" aria-label={item.title}>
        <DetailHead type={item.type} title={item.title} when={`${item.type === 'agent_issue' ? 'Failed' : item.type === 'notice' ? 'Sent' : 'Asked'} ${ago(item.createdAt)}`} dueAt={item.status === 'open' ? item.dueAt : null}>
          {item.from.kind === 'agent' && <span className="with-shape"><AgentShape state={item.type === 'agent_issue' ? 'failed' : 'running'} size={14} />{from.link ? <Link to={from.link}>{from.name}</Link> : from.name || 'An agent'}</span>}
          {item.from.kind === 'person' && <span className="with-shape"><PersonShape name={item.from.name ?? '?'} size={18} />{item.from.name}</span>}
          <span>{places.name(item.system, item.subSystem)}</span>
          {!!run?.playbooks.length && <span>{run.playbooks.length === 1 ? 'Playbook' : 'Playbooks'}: {run.playbooks.map(p => p.name).join(', ')}</span>}
          {details.type === 'approve_action' && <span>Uses {toolName(details.tool)}</span>}
          {details.type === 'approve_action' && details.peopleReached > 0 && <span>Goes to {count(details.peopleReached, 'person', 'people')}</span>}
          {details.type === 'approve_action' && details.sensitive && <Pill tone="gate">Sensitive</Pill>}
          {details.type === 'needs_input' && item.status === 'open' && item.run && <span>Paused until you answer</span>}
          {details.type === 'agent_issue' && details.tries > 1 && <span>Tried {details.tries} times</span>}
        </DetailHead>
        <Decided item={item} />
        {about[details.type]()}
        {lookOnly && <p className="fine">{item.asked.length ? `Waiting on ${item.asked.map(p => p.name).join(' or ')}.` : 'You can look, but someone else decides.'}</p>}
      </section>
      {run && <SoFar run={run} />}
    </>
  )
}

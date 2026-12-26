import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { InboxItem, InboxType, RunSummary } from '../../shared/api/types'
import Button from '../components/Button'
import { useToast } from '../components/Toast'
import type { Places } from '../hooks/usePlaces'
import { useServer } from '../hooks/useServer'
import { useDecide } from '../inbox/useDecide'
import { ago } from '../utils/clock'
import { count } from '../utils/when'
import { RunPlace, StatusPill } from './RunTable'

const Section = ({ title, about, children }: { title: string; about: string; children: ReactNode }) => (
  <section className="jobs-group" aria-label={title}>
    <div className="jobs-head"><h2 className="small">{title}</h2><small>{about}</small></div>
    <div className="run-rows">{children}</div>
  </section>
)

/** What the button that opens the inbox says. */
const ANSWER: Record<InboxType, string> = {
  approve_action: 'Look at it', needs_input: 'Answer it', take_action: 'See what to do', review_draft: 'Review it', agent_issue: 'See the problem', notice: 'Read it',
}

function NeedsRow({ item, places }: { item: InboxItem; places: Places }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const run = useServer('run', [item.run!]).value
  // The list doesn't say what this person may do about it.
  const actions = useServer(item.type === 'agent_issue' ? 'inboxItem' : null, [item.id]).value?.actions ?? []
  const { decide, sending } = useDecide(item, showToast)
  const page = `/operations/runs/${item.run}`
  return (
    <div className="run-row">
      <div className="run-row-text">
        <div className="run-row-title"><Link className="job-name" to={page}>{run?.title ?? item.title}</Link>{run && <StatusPill status={run.status} />}</div>
        {run && <span>{item.type === 'agent_issue' ? run.error ?? item.title : item.title}</span>}
        <small>{run && <><RunPlace run={run} places={places} /> · </>}{item.type === 'agent_issue' ? 'failed' : 'asked'} {ago(item.createdAt)}</small>
      </div>
      <Button onClick={() => void navigate(page)}>Open the run</Button>
      {actions.includes('fix')
        ? <Button variant="primary" onClick={() => void navigate(`${page}?fix=1`)}>Send a fix</Button>
        : actions.includes('run_again')
        ? <Button variant="primary" disabled={sending} onClick={() => void decide({ action: 'run_again' }, 'Started it again.')}>Run it again</Button>
        : <Button variant="primary" onClick={() => void navigate(`/inbox/${item.id}`)}>{ANSWER[item.type]}</Button>}
    </div>
  )
}

/** Runs that can't go on, or went wrong, until this person does something. */
export const NeedsYou = ({ items, places }: { items: InboxItem[]; places: Places }) => items.length > 0 && (
  <Section title="Needs you" about={count(items.length, 'thing')}>{items.map(i => <NeedsRow key={i.id} item={i} places={places} />)}</Section>
)

function Progress({ step }: { step: NonNullable<RunSummary['step']> }) {
  const known = !!step.number && !!step.total
  return (
    <span className="run-progress">
      {known && <span className="run-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, step.number! / step.total! * 100)}%` }} /></span>}
      <span>{known && `Step ${step.number} of ${step.total}: `}{step.name}</span>
    </span>
  )
}

/** Everything that has started, or is about to, and isn't over. */
export const InProgress = ({ runs, places }: { runs: RunSummary[]; places: Places }) => runs.length > 0 && (
  <Section title="In progress" about={count(runs.length, 'run')}>
    {runs.map(r => (
      <div className="run-row" key={r.id}>
        <div className="run-row-text">
          <div className="run-row-title"><Link className="job-name" to={`/operations/runs/${r.id}`}>{r.title}</Link><StatusPill status={r.status} /></div>
          <small><RunPlace run={r} places={places} />{r.startedAt && ` · started ${ago(r.startedAt)}`}</small>
        </div>
        {r.step && <Progress step={r.step} />}
      </div>
    ))}
  </Section>
)

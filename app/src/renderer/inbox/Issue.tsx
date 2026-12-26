import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { InboxDetails, InboxItemDetail } from '../../shared/api/types'
import Button from '../components/Button'
import { useCompanyNow } from '../hooks/useCompany'
import Card from '../ui/Card'
import Markdown from '../ui/Markdown'
import { useDecide } from './useDecide'
import './Inbox.css'

type IssueDetails = Extract<InboxDetails, { type: 'agent_issue' }>

interface FixProps {
  item: InboxItemDetail
  details: IssueDetails
  /** Start with the box for the note open. */
  fixing?: boolean
  onStarted: (said: string) => void
  /** Other buttons beside the ones that start a new run. */
  children?: ReactNode
}

/** What went wrong, and the two ways to get it going again. The inbox and the run's own page both show it. */
export function IssueFix({ item, details, fixing = false, onStarted, children }: FixProps) {
  const navigate = useNavigate()
  const { decide, sending } = useDecide(item, onStarted)
  const [open, setOpen] = useState(fixing)
  const [note, setNote] = useState('')
  const seesRuns = (useCompanyNow()?.membership.person.role ?? 'user') !== 'user'
  const canFix = item.actions.includes('fix')
  const canRun = item.actions.includes('run_again')
  // The server starts the text with the error, which is already in the box.
  const more = (item.body.startsWith(details.error) ? item.body.slice(details.error.length) : item.body).trim()

  return (
    <>
      <div className="callout bad"><h2>What went wrong</h2><p role="note">{details.error}</p>{more && <Markdown text={more} />}</div>
      {item.startedRun && (
        <div className="callout good started" role="status">
          <span><b>{item.decision?.action === 'fix' ? 'Carrying on with the fix.' : 'Running it again.'}</b> This one is done.</span>
          {seesRuns && <Button onClick={() => void navigate(`/operations/runs/${item.startedRun}`)}>Watch the new run</Button>}
        </div>
      )}
      {canFix && open ? (
        <form className="callout fix" onSubmit={e => { e.preventDefault(); if (note.trim()) void decide({ action: 'fix', text: note.trim() }, 'Carrying on with your fix.') }}>
          <label className="note">
            <b>What should the agent do differently?</b>
            <textarea className="input" rows={3} autoFocus value={note} placeholder="For example: use this link instead, then carry on" onChange={e => setNote(e.target.value)} />
          </label>
          <small>A new run picks up from here. It gets your note, what went wrong, and what the first run already did.</small>
          <div className="actions">
            <Button type="submit" variant="primary" disabled={!note.trim() || sending}>{sending ? 'Sending…' : 'Send it and carry on'}</Button>
            <Button variant="ghost" disabled={sending} onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </form>
      ) : (canFix || canRun || children) && (
        <div className="actions">
          {canFix && <Button variant="primary" onClick={() => setOpen(true)}>Send a fix and carry on</Button>}
          {canRun && <Button variant={canFix ? 'secondary' : 'primary'} disabled={sending} onClick={() => void decide({ action: 'run_again' }, 'Started it again.')}>{canFix ? 'Run it again as is' : 'Run it again'}</Button>}
          {children}
        </div>
      )}
    </>
  )
}

/** The ways to be done with it without a new run, and what each one does and doesn't do. */
export function NotFixing({ item, onDecided }: { item: InboxItemDetail; onDecided: (said: string) => void }) {
  const { decide, sending } = useDecide(item, onDecided)
  const close = item.actions.includes('resolve')
  const pause = item.actions.includes('pause_agent')
  if (!close && !pause) return null
  return (
    <Card title="Not fixing it?">
      {close && (
        <div className="row"><span className="row-text"><b>Close it</b><small>Takes this out of the inbox. {item.run ? 'The run stays failed, and the job keeps its schedule.' : 'The job keeps its schedule.'}</small></span>
          <Button disabled={sending} onClick={() => void decide({ action: 'resolve' }, 'Closed it.')}>Close, nothing more to do</Button></div>
      )}
      {pause && (
        <div className="row"><span className="row-text"><b>Pause the agent</b><small>It won’t start anything new, in any job, until an admin turns it back on. Only admins see this.</small></span>
          <Button disabled={sending} onClick={() => void decide({ action: 'pause_agent' }, 'Paused the agent. It won’t start anything new.')}>Pause the agent</Button></div>
      )}
    </Card>
  )
}

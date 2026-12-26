import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { InboxAction, InboxDetails, InboxItemDetail } from '../../shared/api/types'
import Button from '../components/Button'
import { useCompanyNow } from '../hooks/useCompany'
import ChoiceButton, { type Choice } from '../ui/ChoiceButton'
import Markdown from '../ui/Markdown'
import { useDecide } from './useDecide'
import './Inbox.css'

interface Props {
  item: InboxItemDetail
  details: Extract<InboxDetails, { type: 'agent_issue' }>
  /** Start with the box for the note open. */
  fixing?: boolean
  /** Something is running because of it, so there's something to watch. */
  onStarted: (said: string) => void
  /** It's dealt with, and nothing runs. */
  onDecided: (said: string) => void
  /** Already on the run's page, so no link to it. */
  onRunPage?: boolean
}

/** What went wrong, and everything a person can do about it. The inbox and the run's own page both show it. */
export function IssueFix({ item, details, fixing = false, onStarted, onDecided, onRunPage = false }: Props) {
  const navigate = useNavigate()
  const start = useDecide(item, onStarted)
  const end = useDecide(item, onDecided)
  const sending = start.sending || end.sending
  const [open, setOpen] = useState(fixing)
  const [note, setNote] = useState('')
  const seesRuns = (useCompanyNow()?.membership.person.role ?? 'user') !== 'user'
  const can = (action: InboxAction) => item.actions.includes(action)
  // The server starts the text with the error, which is already in the box.
  const more = (item.body.startsWith(details.error) ? item.body.slice(details.error.length) : item.body).trim()

  const choices: Choice[] = [
    ...can('fix') ? [{ label: 'Send a fix and resume', about: 'The same run picks up where it stopped, with your note.', onChoose: () => setOpen(true) }]
      : item.resumeProblem && item.actions.length ? [{ label: 'Send a fix and resume', about: item.resumeProblem, onChoose: () => {}, off: true }] : [],
    ...can('run_again') ? [{ label: item.run ? 'Restart the run' : 'Start the job', about: item.run ? 'A new run does it all from the beginning, with the same instructions.' : 'Tries to start it again.', onChoose: () => void start.decide({ action: 'run_again' }, item.run ? 'Restarted it.' : 'Started it.') }] : [],
    ...can('complete') ? [{ label: 'Mark the run as complete', about: 'It’s fine, or you finished it yourself. The run counts as done, and nothing else runs.', onChoose: () => void end.decide({ action: 'complete' }, 'Marked the run as complete.') }] : [],
    ...can('resolve') ? [{ label: 'Do nothing', about: item.run ? 'Marks this as done in the inbox. The run stays failed.' : 'Marks this as done in the inbox.', onChoose: () => void end.decide({ action: 'resolve' }, 'Marked as done.') }] : [],
    ...can('pause_agent') ? [{ label: 'Pause the agent', about: 'It starts nothing new, in any job, until an admin turns it back on.', apart: true, onChoose: () => void end.decide({ action: 'pause_agent' }, 'Paused the agent. It won’t start anything new.') }] : [],
  ]
  const action = item.decision?.action
  const watch = item.startedRun ?? (action === 'fix' && !onRunPage ? item.run : null)

  return (
    <>
      <div className="callout bad"><h2>What went wrong</h2><p role="note">{details.error}</p>{more && <Markdown text={more} />}</div>
      {watch && (
        <div className="callout good started" role="status">
          <b>{action === 'fix' ? 'The run is carrying on with the fix.' : 'A new run started.'}</b>
          {seesRuns && <Button onClick={() => void navigate(`/operations/runs/${watch}`)}>{item.startedRun ? 'Watch the new run' : 'Watch the run'}</Button>}
        </div>
      )}
      {can('fix') && open ? (
        <form className="callout fix" onSubmit={e => { e.preventDefault(); if (note.trim()) void start.decide({ action: 'fix', text: note.trim() }, 'Sent. The run is carrying on.') }}>
          <label className="note">
            <b>What should the agent do differently?</b>
            <textarea className="input" rows={3} autoFocus value={note} placeholder="For example: use this link instead, then carry on" onChange={e => setNote(e.target.value)} />
          </label>
          <small>The same run picks up where it stopped. The agent still knows everything it did so far.</small>
          <div className="actions">
            <Button type="submit" variant="primary" disabled={!note.trim() || sending}>{sending ? 'Sending…' : 'Send and resume'}</Button>
            <Button variant="ghost" disabled={sending} onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </form>
      ) : choices.length > 0 && <div className="actions"><ChoiceButton choices={choices} disabled={sending} /></div>}
    </>
  )
}

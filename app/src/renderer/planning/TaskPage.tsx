import { useEffect, useRef, useState } from 'react'
import { STATUS, TASK_STATUSES, list, readStatus } from '../../shared/planning/planning'
import { addNote, isLate, readTasks, splitNotes, writeTask, type PlanTask } from '../../shared/planning/tasks'
import Button from '../components/Button'
import type { WholeCompany } from '../hooks/useEverySystem'
import Markdown from '../ui/Markdown'
import Pill from '../ui/Pill'
import { longDate, nameIn, statusOf, today } from './planItems'
import { EditHint, NotSet, PropertyRows } from './PlanParts'

interface Props {
  task: PlanTask
  whole: WholeCompany
  /** Whose name a new note has. */
  by: string
  hasDraft: boolean
  /** Left out in the Live Version, where a task is only for reading. Null takes it out. */
  onChange?: (before: PlanTask, after: PlanTask | null) => Promise<boolean>
  onBack: () => void
  onFile: (link: string) => void
}

/** Text that's saved when the person leaves it. */
function LongText({ label, value, rows, placeholder, onSave }: { label: string; value: string; rows: number; placeholder: string; onSave: (value: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <textarea
      className="plan-input" aria-label={label} rows={Math.max(rows, value.split('\n').length + 1)} placeholder={placeholder} value={typed ?? value} onChange={e => setTyped(e.target.value)}
      onBlur={() => { if (typed !== null && typed.trim() !== value) onSave(typed.trim()); setTyped(null) }}
    />
  )
}

/** One task, with everything that's written about it. */
export default function TaskPage({ task, whole, by, hasDraft, onChange, onBack, onFile }: Props) {
  const [note, setNote] = useState('')
  const [deleting, setDeleting] = useState(false)
  const status = statusOf(task.status)
  const { details, notes } = splitNotes(task.description)
  const late = isLate(task, today())

  // Two quick changes: the second one starts from what the first one wrote, not from what's still on the page.
  const newest = useRef(task)
  const waiting = useRef(0)
  const turn = useRef<Promise<unknown>>(Promise.resolve())
  useEffect(() => { if (!waiting.current) newest.current = task })
  const change = (edit: (task: PlanTask) => PlanTask): Promise<boolean> => {
    waiting.current++
    const mine = turn.current.then(async () => {
      try {
        const [after] = readTasks(writeTask(edit(newest.current)))
        const ok = await onChange!(newest.current, after)
        if (ok) newest.current = after
        return ok
      } finally { waiting.current-- }
    })
    turn.current = mine.catch(() => null)
    return mine
  }
  const set = (key: string, value: string) => {
    if (key === 'title' && !value) return
    void change(t => key === 'title' ? { ...t, title: value } : key === 'status' ? { ...t, status: readStatus(value) ?? t.status }
      : key === 'owner' ? { ...t, owners: list(value) } : { ...t, [key]: value || null })
  }
  const add = async () => {
    const text = note.trim()
    if (!text) return
    if (await change(t => addNote(t, { date: today(), by, text }))) setNote('')
  }

  return (
    <section className="card plan-task" aria-label={task.title}>
      <div className="plan-task-top"><button type="button" className="plan-text-button" onClick={onBack}>‹ All tasks</button>{!onChange && <EditHint hasDraft={hasDraft} />}</div>
      <h2 className={task.status === 'complete' ? 'done' : ''}>{task.title}</h2>
      <PropertyRows onSet={onChange && set} rows={[
        ...(onChange ? [{ name: 'Title', value: task.title, edit: { key: 'title', value: task.title } }] : []),
        { name: 'Status', value: <Pill tone={status.tone}>{status.label}</Pill>, edit: { key: 'status', value: STATUS[task.status], options: TASK_STATUSES.map(s => STATUS[s]), required: true } },
        { name: 'Owners', value: task.owners.map(o => nameIn(whole, o)).join(', '), edit: { key: 'owner', value: task.owners.join(', '), hint: 'Put a comma between names' } },
        { name: 'Start', value: task.start && longDate(task.start), edit: { key: 'start', value: task.start ?? '', type: 'date' } },
        { name: 'Due', value: task.due && <span className={late ? 'plan-late' : undefined}>{longDate(task.due)}{late && ', late'}</span>, edit: { key: 'due', value: task.due ?? '', type: 'date' } },
      ]} />
      {task.start && task.due && task.due < task.start && <p className="plan-late" role="alert">It’s due before it starts.</p>}

      <h3>Details</h3>
      {onChange
        ? <LongText label="Details" rows={5} value={details} placeholder="What’s needed, links, or a list of steps. Markdown works here." onSave={value => void change(t => ({ ...t, description: splitNotes(t.description).join(value) }))} />
        : details ? <Markdown text={details} onFile={onFile} /> : <p><NotSet /></p>}

      <h3>Notes</h3>
      {notes ? <Markdown text={notes} onFile={onFile} /> : <p className="plan-none">No notes yet.</p>}
      {onChange && (
        <form className="plan-note" onSubmit={e => { e.preventDefault(); void add() }}>
          <textarea className="plan-input" aria-label="New note" rows={2} placeholder="Add what happened, a question, or a decision" value={note} onChange={e => setNote(e.target.value)} />
          <Button variant="outline" type="submit" disabled={!note.trim()}>Add note</Button>
        </form>
      )}
      {onChange && <footer>{deleting
        ? <><span>Delete this task?</span><Button size="sm" variant="ghost" onClick={() => setDeleting(false)}>Keep it</Button><Button size="sm" variant="outline" onClick={() => void turn.current.then(() => onChange(newest.current, null)).then(ok => { if (ok) onBack(); else setDeleting(false) })}>Delete</Button></>
        : <Button size="sm" variant="ghost" onClick={() => setDeleting(true)}>Delete task</Button>}</footer>}
    </section>
  )
}

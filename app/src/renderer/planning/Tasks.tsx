import { useState } from 'react'
import { Link } from 'react-router-dom'
import { plainText, STATUS, TASK_STATUSES, list, type StatusId } from '../../shared/planning/planning'
import { isLate, openFirst, splitNotes, taskKeys, type PlanTask } from '../../shared/planning/tasks'
import Button from '../components/Button'
import Input from '../components/Input'
import Modal from '../components/Modal'
import Select from '../components/Select'
import type { WholeCompany } from '../hooks/useEverySystem'
import Pill from '../ui/Pill'
import { count } from '../utils/when'
import { nameIn, shortDate, statusOf, today } from './planItems'
import { OwnerShapes, Segments } from './PlanParts'
import TaskPage from './TaskPage'

type Sort = 'written' | 'due' | 'status' | 'owner'
const SORTS: Record<Sort, string> = { written: 'List order', due: 'Due date', status: 'Status', owner: 'Owner' }
const EMPTY: PlanTask = { title: '', status: 'to-do', owners: [], start: null, due: null, description: '' }

/** The tasks in the order someone asked for. Ones without a date or an owner go last. */
export function sortTasks(tasks: PlanTask[], by: Sort): PlanTask[] {
  if (by === 'written') return tasks
  const key = (t: PlanTask) => by === 'due' ? t.due ?? '9999' : by === 'owner' ? t.owners.join(', ').toLowerCase() || '\uffff' : String(TASK_STATUSES.indexOf(t.status))
  return [...tasks].sort((a, b) => key(a).localeCompare(key(b)))
}

const dates = (t: PlanTask) => t.start && t.due ? `${shortDate(t.start)} to ${shortDate(t.due)}` : t.due ? shortDate(t.due) : t.start ? `From ${shortDate(t.start)}` : ''

function NewTask({ whole, onSave, onClose }: { whole: WholeCompany; onSave: (task: PlanTask) => Promise<boolean>; onClose: () => void }) {
  const [now, setNow] = useState(EMPTY)
  const [owners, setOwners] = useState('')
  const [working, setWorking] = useState(false)
  const set = (next: Partial<PlanTask>) => setNow({ ...now, ...next })
  const backwards = !!now.start && !!now.due && now.due < now.start
  const ready = !!now.title.trim() && !backwards && !working
  const save = async () => {
    if (!ready) return
    setWorking(true)
    const ok = await onSave({ ...now, title: now.title.trim(), owners: list(owners), description: now.description.trim() })
    setWorking(false)
    if (ok) onClose()
  }
  return (
    <Modal
      isOpen onClose={onClose} maxWidth={560} title="New task"
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={!ready} onClick={() => void save()}>{working ? 'Adding…' : 'Add task'}</Button>
      </>}
    >
      <form className="plan-new" onSubmit={e => { e.preventDefault(); void save() }}>
        <label><span>Task</span><Input autoFocus maxLength={160} value={now.title} onChange={e => set({ title: e.target.value })} placeholder="What has to get done" /></label>
        <div className="plan-pair">
          <div><span>Status</span><Select required label="Status" value={now.status} options={TASK_STATUSES} labels={STATUS} onChange={s => set({ status: s as StatusId })} /></div>
          <label><span>Owners</span><Input list="task-people" value={owners} onChange={e => setOwners(e.target.value)} placeholder="Put a comma between names" /></label>
          <datalist id="task-people">{whole.people.map(p => <option key={p.login} value={p.name} />)}</datalist>
        </div>
        <div className="plan-pair">
          <label><span>Start</span><Input type="date" value={now.start ?? ''} onChange={e => set({ start: e.target.value || null })} /></label>
          <label><span>Due</span><Input type="date" value={now.due ?? ''} onChange={e => set({ due: e.target.value || null })} /></label>
        </div>
        {backwards && <p role="alert">It’s due before it starts.</p>}
        <label><span>Details <small>Optional</small></span><textarea rows={5} value={now.description} onChange={e => set({ description: e.target.value })} /></label>
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}

/** A few tasks for a project's overview, the open ones first. */
export function TaskList({ tasks, whole, linkTo }: { tasks: PlanTask[]; whole: WholeCompany; linkTo: (key: string) => string }) {
  const keys = taskKeys(tasks)
  const now = today()
  const some = openFirst(tasks).slice(0, ON_OVERVIEW)
  return (
    <ul className="plan-task-list">
      {some.map(t => {
        const key = keys[tasks.indexOf(t)]
        const done = t.status === 'complete'
        return (
          <li key={key} className={done ? 'done' : ''}>
            <Link to={linkTo(key)} aria-label={done ? `${t.title}, complete` : undefined}>{t.title}</Link>
            <small className={isLate(t, now) ? 'plan-late' : ''}>{t.due ? `${isLate(t, now) ? 'Late, due' : 'Due'} ${shortDate(t.due)}` : 'No due date'}</small>
            <OwnerShapes owners={t.owners.map(o => nameIn(whole, o))} />
          </li>
        )
      })}
      {tasks.length > some.length && <li className="more">And {tasks.length - some.length} more</li>}
    </ul>
  )
}
const ON_OVERVIEW = 8

interface Props {
  tasks: PlanTask[]
  whole: WholeCompany
  /** Left out in the Live Version, where tasks are only for reading. Null for `before` adds one, and for `after` takes it out. */
  onChange?: (before: PlanTask | null, after: PlanTask | null) => Promise<boolean>
  onFile: (link: string) => void
  /** Which task is open, and how to open one. Null goes back to the list. */
  open: string | null
  linkTo: (key: string) => string
  onOpen: (key: string | null) => void
  /** Whose name a new note has. */
  by: string
  /** Whether this person has a draft of the project, when the page shows the Live Version. */
  hasDraft: boolean
  /** The file itself, for someone who'd rather read or write that. */
  source: string
  onSource?: (text: string) => void
}

/** A project's tasks.md: a list to sort and change, each task by itself, or the file as it's written. */
export default function Tasks({ tasks, whole, onChange, onFile, open, linkTo, onOpen, by, hasDraft, source, onSource }: Props) {
  const [as, setAs] = useState<'list' | 'markdown'>('list')
  const [sort, setSort] = useState<Sort>('written')
  const [hideDone, setHideDone] = useState(false)
  const [adding, setAdding] = useState(false)
  /** The new title of the open task, until the address has it too. */
  const [renamed, setRenamed] = useState<string | null>(null)
  const done = tasks.filter(t => t.status === 'complete').length
  const shown = sortTasks(tasks, sort).filter(t => !hideDone || t.status !== 'complete')
  const now = today()
  const keys = taskKeys(tasks)

  const chosen = open === null ? undefined : tasks[keys.indexOf(open)] ?? tasks[keys.indexOf(renamed ?? '')]
  if (chosen) return (
    <TaskPage
      task={chosen} whole={whole} by={by} hasDraft={hasDraft} onBack={() => onOpen(null)} onFile={onFile}
      onChange={onChange && (async (before, after) => {
        const moved = !!after && after.title !== before.title
        if (moved) setRenamed(after.title)
        const ok = await onChange(before, after)
        if (ok && moved) onOpen(after.title)
        return ok
      })}
    />
  )

  return (
    <section className="card plan-tasks" aria-label="Tasks">
      <div className="card-head">
        <h2>Tasks {tasks.length > 0 && <small>{done} of {tasks.length} complete</small>}</h2>
        {(tasks.length > 0 || !!source) && <Segments label="Show tasks as" value={as} onChange={setAs} options={[{ value: 'list', label: 'List' }, { value: 'markdown', label: 'Markdown' }]} />}
        {onChange && as === 'list' && <Button variant="outline" onClick={() => setAdding(true)}>Add a task</Button>}
      </div>
      {open !== null && <p className="card-empty" role="status">“{open}” isn’t in this version of the project.</p>}
      {as === 'markdown' ? <>
        <p className="card-empty">This is the project’s tasks.md. Each task starts with ## and its title. {onSource ? 'You can change it here, and the list follows.' : ''}</p>
        {onSource ? <textarea className="plan-input plan-source-text" aria-label="tasks.md" spellCheck={false} rows={Math.max(16, source.split('\n').length + 1)} value={source} onChange={e => onSource(e.target.value)} />
          : <pre className="plan-source-text" aria-label="tasks.md">{source.trim()}</pre>}
      </> : <>
        {tasks.length > 1 && (
          <div className="plan-task-look">
            <span>Sort by</span><Select required label="Sort by" value={sort} options={Object.keys(SORTS)} labels={SORTS} onChange={s => setSort(s as Sort)} />
            {done > 0 && <label className="plan-check"><input type="checkbox" checked={hideDone} onChange={e => setHideDone(e.target.checked)} />Hide complete</label>}
          </div>
        )}
        {!tasks.length && <p className="card-empty">No tasks yet. {onChange ? 'Add the first one.' : 'Press “Make edits” to add them.'}</p>}
        {tasks.length > 0 && !shown.length && <p className="card-empty">Everything is complete.</p>}
        {shown.length > 0 && (
          <table className="plan-table">
            <thead><tr><th scope="col">Task</th><th scope="col" className="col-task-status">Status</th><th scope="col" className="col-ends">Dates</th><th scope="col" className="col-owner">Owner</th></tr></thead>
            <tbody>
              {shown.map(t => {
                const key = keys[tasks.indexOf(t)]
                const status = statusOf(t.status)
                const { details, notes } = splitNotes(t.description)
                const about = plainText((details || notes).split(/\n\s*\n/)[0])
                return (
                  <tr key={key} className={t.status === 'complete' ? 'done' : ''}>
                    <td><Link className="plan-task-name" to={linkTo(key)}>{t.title}</Link>{about && <small>{about}</small>}</td>
                    <td>{onChange ? <Select required label={`Status of ${t.title}`} value={t.status} options={TASK_STATUSES} labels={STATUS} onChange={s => { if (s !== t.status) void onChange(t, { ...t, status: s as StatusId }) }} /> : <Pill tone={status.tone}>{status.label}</Pill>}</td>
                    <td>{isLate(t, now) ? <span className="plan-late">{dates(t)}, late</span> : dates(t) || <span className="plan-none">No date</span>}</td>
                    <td><OwnerShapes owners={t.owners.map(o => nameIn(whole, o))} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </>}
      {adding && onChange && <NewTask whole={whole} onClose={() => setAdding(false)} onSave={next => onChange(null, next)} />}
    </section>
  )
}

/** A project's tasks in a few words. */
export const tasksInWords = (tasks: PlanTask[]): string => {
  const late = tasks.filter(t => isLate(t, today())).length
  return `${tasks.filter(t => t.status === 'complete').length} of ${count(tasks.length, 'task')} complete${late ? `, ${late} late` : ''}`
}

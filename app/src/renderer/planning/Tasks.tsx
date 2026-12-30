import { useState } from 'react'
import { plainText, STATUS, TASK_STATUSES, list, type StatusId } from '../../shared/planning/planning'
import { isLate, type PlanTask } from '../../shared/planning/tasks'
import Button from '../components/Button'
import Input from '../components/Input'
import Modal from '../components/Modal'
import Select from '../components/Select'
import type { WholeCompany } from '../hooks/useEverySystem'
import Markdown from '../ui/Markdown'
import Pill from '../ui/Pill'
import { count } from '../utils/when'
import { nameIn, shortDate, statusOf, today } from './planItems'
import { OwnerShapes } from './PlanParts'

type Sort = 'written' | 'due' | 'status' | 'owner'
const SORTS: Record<Sort, string> = { written: 'As written', due: 'Due date', status: 'Status', owner: 'Owner' }
const EMPTY: PlanTask = { title: '', status: 'to-do', owners: [], start: null, due: null, description: '' }

/** The tasks in the order someone asked for. Ones without a date or an owner go last. */
export function sortTasks(tasks: PlanTask[], by: Sort): PlanTask[] {
  if (by === 'written') return tasks
  const key = (t: PlanTask) => by === 'due' ? t.due ?? '9999' : by === 'owner' ? t.owners.join(', ').toLowerCase() || '\uffff' : String(TASK_STATUSES.indexOf(t.status))
  return [...tasks].sort((a, b) => key(a).localeCompare(key(b)))
}

const dates = (t: PlanTask) => t.start && t.due ? `${shortDate(t.start)} to ${shortDate(t.due)}` : t.due ? shortDate(t.due) : t.start ? `From ${shortDate(t.start)}` : ''

function TaskForm({ task, whole, onSave, onRemove, onClose }: { task: PlanTask | null; whole: WholeCompany; onSave: (task: PlanTask) => Promise<boolean>; onRemove?: () => Promise<boolean>; onClose: () => void }) {
  const [now, setNow] = useState(task ?? EMPTY)
  const [owners, setOwners] = useState((task?.owners ?? []).join(', '))
  const [working, setWorking] = useState(false)
  const set = (next: Partial<PlanTask>) => setNow({ ...now, ...next })
  const backwards = !!now.start && !!now.due && now.due < now.start
  const ready = !!now.title.trim() && !backwards && !working
  const finish = async (doing: () => Promise<boolean>) => {
    setWorking(true)
    const ok = await doing()
    setWorking(false)
    if (ok) onClose()
  }
  const save = () => { if (ready) void finish(() => onSave({ ...now, title: now.title.trim(), owners: list(owners), description: now.description.trim() })) }
  return (
    <Modal
      isOpen onClose={onClose} maxWidth={560} title={task ? 'Edit task' : 'New task'}
      footer={<>
        {onRemove && <Button variant="ghost" disabled={working} onClick={() => void finish(onRemove)}>Delete task</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={!ready} onClick={save}>{working ? 'Saving…' : task ? 'Save task' : 'Add task'}</Button>
      </>}
    >
      <form className="plan-new" onSubmit={e => { e.preventDefault(); save() }}>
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
        <label><span>Description <small>Optional</small></span><textarea rows={5} value={now.description} onChange={e => set({ description: e.target.value })} /></label>
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}

interface Props {
  tasks: PlanTask[]
  whole: WholeCompany
  /** Left out in the Live Version, where tasks are only for reading. Null for `before` adds one, and for `after` takes it out. */
  onChange?: (before: PlanTask | null, after: PlanTask | null) => Promise<boolean>
  onFile: (link: string) => void
}

/** A project's tasks.md as a list to sort, filter and change. */
export default function Tasks({ tasks, whole, onChange, onFile }: Props) {
  const [sort, setSort] = useState<Sort>('written')
  const [hideDone, setHideDone] = useState(false)
  const [form, setForm] = useState<{ task: PlanTask | null } | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const done = tasks.filter(t => t.status === 'complete').length
  const shown = sortTasks(tasks, sort).filter(t => !hideDone || t.status !== 'complete')
  const now = today()

  return (
    <section className="card plan-tasks" aria-label="Tasks">
      <div className="card-head">
        <h2>Tasks {tasks.length > 0 && <small>{done} of {tasks.length} complete</small>}</h2>
        {tasks.length > 1 && <Select required label="Sort by" value={sort} options={Object.keys(SORTS)} labels={SORTS} onChange={s => setSort(s as Sort)} />}
        {done > 0 && <label className="plan-check"><input type="checkbox" checked={hideDone} onChange={e => setHideDone(e.target.checked)} />Hide complete</label>}
        {onChange && <Button variant="outline" onClick={() => setForm({ task: null })}>Add a task</Button>}
      </div>
      {!tasks.length && <p className="card-empty">No tasks yet. {onChange ? 'Add the first one.' : 'Press “Make edits” to add them.'}</p>}
      {tasks.length > 0 && !shown.length && <p className="card-empty">Everything is complete.</p>}
      {shown.length > 0 && (
        <table className="plan-table">
          <thead><tr><th scope="col">Task</th><th scope="col" className="col-task-status">Status</th><th scope="col" className="col-ends">Dates</th><th scope="col" className="col-owner">Owner</th></tr></thead>
          <tbody>
            {shown.map((t, i) => {
              const id = `${t.title} ${i}`
              const status = statusOf(t.status)
              return (
                <tr key={id} className={t.status === 'complete' ? 'done' : ''}>
                  <td>
                    <button type="button" className="plan-task-name" aria-expanded={onChange ? undefined : open === id} onClick={() => onChange ? setForm({ task: t }) : setOpen(open === id ? null : id)}>{t.title}</button>
                    {t.description && (open === id && !onChange ? <Markdown text={t.description} onFile={onFile} /> : <small>{plainText(t.description)}</small>)}
                  </td>
                  <td>{onChange ? <Select required label={`Status of ${t.title}`} value={t.status} options={TASK_STATUSES} labels={STATUS} onChange={s => { if (s !== t.status) void onChange(t, { ...t, status: s as StatusId }) }} /> : <Pill tone={status.tone}>{status.label}</Pill>}</td>
                  <td>{isLate(t, now) ? <span className="plan-late">{dates(t)}, late</span> : dates(t) || <span className="plan-none">No date</span>}</td>
                  <td><OwnerShapes owners={t.owners.map(o => nameIn(whole, o))} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {form && onChange && (
        <TaskForm task={form.task} whole={whole} onClose={() => setForm(null)} onSave={next => onChange(form.task, next)} onRemove={form.task ? () => onChange(form.task, null) : undefined} />
      )}
    </section>
  )
}

/** A project's tasks in a few words. */
export const tasksInWords = (tasks: PlanTask[]): string => {
  const late = tasks.filter(t => isLate(t, today())).length
  return `${tasks.filter(t => t.status === 'complete').length} of ${count(tasks.length, 'task')} complete${late ? `, ${late} late` : ''}`
}

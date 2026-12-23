import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Project } from '../../shared/work/work'
import Button from '../components/Button'
import Input from '../components/Input'
import Modal from '../components/Modal'
import Select from '../components/Select'
import { useToast } from '../components/Toast'
import { useEverySystem, type OpenSystem } from '../hooks/useEverySystem'
import { useProfile } from '../hooks/useProfile'
import { logCrumb } from '../utils/breadcrumb'
import { registerDraft } from '../utils/draftStore'
import { draftNameFor } from '../utils/newItem'
import { rememberDraft } from '../utils/openVersion'
import { jobFile, jobPath, missingFrom, type NewJob, type Starts } from './newJob'
import '../system/NewItemDialog.css'

const STARTS: Record<Starts, string> = { person: 'When someone starts it', daily: 'Every day', weekdays: 'Weekdays', weekly: 'Once a week', app: 'When another app asks for it' }
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const Field = ({ label, hint, wide, children }: { label: string; hint?: ReactNode; wide?: boolean; children: ReactNode }) => (
  <div className={`new-item-field${wide ? ' wide' : ''}`}><span className="new-item-label">{label}</span>{children}{hint && <small>{hint}</small>}</div>
)

function NewJobDialog({ systems, people, needsProject, onClose }: { needsProject: boolean; systems: OpenSystem[]; people: { login: string; name: string }[]; onClose: () => void }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const me = useProfile().login.toLowerCase()
  const [systemId, setSystemId] = useState(systems[0].id)
  const system = systems.find(s => s.id === systemId)!
  const [projects, setProjects] = useState<Project[]>([])
  const [working, setWorking] = useState(false)
  const [typed, setJob] = useState<NewJob>({
    name: '', description: '', agent: '', playbooks: [], starts: 'person', time: '09:00', weekday: '1', app: '',
    owner: '', project: '', budget: '', minutes: '', hourly: '', retries: '1',
  })
  // It's theirs until they choose someone else.
  const job = { ...typed, owner: typed.owner || (people.find(p => p.login.toLowerCase() === me)?.login ?? '') }
  const set = (change: Partial<NewJob>) => setJob(j => ({ ...j, ...change }))

  useEffect(() => {
    let cancelled = false
    void window.api.system.work(system.folder).then(r => { if (!cancelled) setProjects(r.projects?.filter(p => p.approved && !p.state) ?? []) }, () => {})
    return () => { cancelled = true }
  }, [system.folder])

  const agent = system.contents.agents.find(a => a.id === job.agent)
  // An agent can't follow a procedure that's written for a person.
  const playbooks = system.contents.playbooks.filter(p => p.kind !== 'sop' && (!agent || agent.playbooks.includes(p.id)))
  const path = jobPath(job.name)
  const missing = missingFrom(job, needsProject)
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const planned = ['daily', 'weekdays', 'weekly'].includes(job.starts)

  const create = async () => {
    if (missing || !path) return
    setWorking(true)
    const taken = (await window.api.fs.stat(`${system.folder}/${path}`).catch(() => ({ ok: false }))).ok
    if (taken) { setWorking(false); showToast('There’s already a job with this name.'); return }
    const name = draftNameFor(job.name)
    const draft = await window.api.drafts.create(system.folder, name)
    if (!draft.ok || !draft.branch || !draft.folder) { setWorking(false); showToast(`Couldn’t create the draft. ${draft.error ?? ''}`); return }
    logCrumb('added a job')
    registerDraft(system.id, draft.branch, name)
    rememberDraft(system.id, draft.branch)
    const made = await window.api.fs.createFile(`${draft.folder}/${path}`, jobFile(job, timeZone))
    showToast(made.ok ? 'The job is in a new draft. Submit it for review to make it live.' : `The draft is ready, but Atlas couldn’t add the job. ${made.error ?? ''}`)
    void navigate(`/system/${system.id}`)
  }

  return (
    <Modal
      isOpen onClose={working ? () => {} : onClose} maxWidth={560} title="New job"
      subtitle="Starts on a new draft. Nothing runs until it’s reviewed and published."
      footer={<>
        <span className="new-item-draft">{missing ?? `New draft: “${draftNameFor(job.name)}”`}</span>
        <Button variant="ghost" disabled={working} onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={!!missing || working} onClick={() => void create()}>{working ? 'Creating…' : 'Create draft'}</Button>
      </>}
    >
      <div className="new-item">
        <Field label="Name" wide><Input autoFocus aria-label="Name" maxLength={60} placeholder="For example: Answer order questions" value={job.name} onChange={e => set({ name: e.target.value })} /></Field>
        <Field label="What it does" wide><Input aria-label="What it does" placeholder="For example: Answers questions about orders and drafts the replies." value={job.description} onChange={e => set({ description: e.target.value })} /></Field>
        {systems.length > 1 && (
          <Field label="System">
            <Select required label="System" value={systemId} options={systems.map(s => s.id)} labels={Object.fromEntries(systems.map(s => [s.id, s.name]))} onChange={id => { setSystemId(id); set({ agent: '', playbooks: [], project: '' }) }} />
          </Field>
        )}
        <Field label="Agent" wide={systems.length < 2} hint={!agent && 'Without one, Atlas runs the playbooks itself.'}>
          <Select label="Agent" placeholder="None" value={job.agent} options={system.contents.agents.map(a => a.id)} labels={Object.fromEntries(system.contents.agents.map(a => [a.id, a.name]))} onChange={id => set({ agent: id, playbooks: [] })} />
        </Field>
        <Field label="Playbooks it runs" wide hint={!playbooks.length && `${agent ? 'This agent' : system.name} doesn’t have any playbooks yet.`}>
          {playbooks.length > 0 && (
            <div className="job-playbooks" role="group" aria-label="Playbooks it runs">
              {playbooks.map(p => (
                <label key={p.id}><input type="checkbox" checked={job.playbooks.includes(p.id)} onChange={e => set({ playbooks: e.target.checked ? [...job.playbooks, p.id] : job.playbooks.filter(id => id !== p.id) })} />{p.name}</label>
              ))}
            </div>
          )}
        </Field>
        <Field label="When it starts" wide={job.starts === 'person'}>
          <Select required label="When it starts" value={job.starts} options={Object.keys(STARTS)} labels={STARTS} onChange={starts => set({ starts: starts as Starts })} />
        </Field>
        {job.starts === 'app' && <Field label="Which app" hint="The name it uses when it calls Atlas."><Input aria-label="Which app" placeholder="For example: helpdesk" value={job.app} onChange={e => set({ app: e.target.value })} /></Field>}
        {planned && <Field label="Time" hint={`${timeZone.replace(/_/g, ' ')} time`}><Input type="time" aria-label="Time" value={job.time} onChange={e => set({ time: e.target.value })} /></Field>}
        {job.starts === 'weekly' && (
          <Field label="Day" wide>
            <Select required label="Day" value={job.weekday} options={DAYS.map((_, i) => String((i + 1) % 7))} labels={Object.fromEntries(DAYS.map((d, i) => [String((i + 1) % 7), d]))} onChange={weekday => set({ weekday })} />
          </Field>
        )}
        <Field label="Owner" hint="Hears about it when something goes wrong.">
          <Select label="Owner" placeholder="Choose one" value={job.owner} options={people.map(p => p.login)} labels={Object.fromEntries(people.map(p => [p.login, p.name]))} onChange={owner => set({ owner })} />
        </Field>
        <Field label="Project" hint={needsProject ? projects.length ? 'Every job is for an approved project.' : `${system.name} has no approved project yet. Publish one first.` : undefined}>
          <Select label="Project" placeholder={needsProject ? 'Choose one' : 'None'} value={job.project} options={projects.map(p => p.path)} labels={Object.fromEntries(projects.map(p => [p.path, p.name]))} onChange={project => set({ project })} />
        </Field>
        <Field label="Most it can spend a run, in dollars" hint="Left empty, it gets the company’s usual budget."><Input type="number" min="0" step="0.5" aria-label="Most it can spend a run" value={job.budget} onChange={e => set({ budget: e.target.value })} /></Field>
        <Field label="Minutes a run saves" hint="How long a person would take to do the same work."><Input type="number" min="0" step="5" aria-label="Minutes a run saves" value={job.minutes} onChange={e => set({ minutes: e.target.value })} /></Field>
        <Field label="Cost of that person an hour, in dollars" hint="Used to work out what the saved time is worth."><Input type="number" min="0" step="5" aria-label="Cost of that person an hour" value={job.hourly} onChange={e => set({ hourly: e.target.value })} /></Field>
        <Field label="If it fails"><Select required label="If it fails" value={job.retries} options={['0', '1', '2', '3', '4', '5']} labels={{ 0: 'Don’t try again', 1: 'Try once more', 2: 'Try 2 more times', 3: 'Try 3 more times', 4: 'Try 4 more times', 5: 'Try 5 more times' }} onChange={retries => set({ retries })} /></Field>
      </div>
    </Modal>
  )
}

/** Plan a new job. Like any other change, it starts as a draft. */
export default function NewJobButton() {
  const whole = useEverySystem()
  const [open, setOpen] = useState(false)
  if (!whole?.systems.length) return null
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>+ New job</Button>
      {open && <NewJobDialog systems={whole.systems} people={whole.people} needsProject={whole.jobsNeedProject} onClose={() => setOpen(false)} />}
    </>
  )
}

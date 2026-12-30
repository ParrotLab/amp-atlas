import { useState } from 'react'
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom'
import { GOING, partOf, readUpdates, STAGES, STATUS, STATUSES, type PlanLink, type PlanUpdate } from '../../shared/planning/planning'
import { changeTask, newTasks, readTasks, type PlanTask } from '../../shared/planning/tasks'
import Button from '../components/Button'
import Modal from '../components/Modal'
import Select from '../components/Select'
import { useToast } from '../components/Toast'
import type { WholeCompany } from '../hooks/useEverySystem'
import { useCopy } from '../hooks/useCopy'
import { useProfile } from '../hooks/useProfile'
import { workChanged } from '../hooks/useWork'
import { DraftBar } from '../planning/DraftBar'
import DraftsCard, { LinkDraft } from '../planning/DraftsCard'
import {
  concern, draftsOf, longDate, partForClaude, projectForClaude, projectStatus, slugOf, today, type AllPlans, type ProjectPlan,
} from '../planning/planItems'
import PlanDocument from '../planning/PlanDocument'
import { BriefsCard, CopyForClaude, LinksCard, Owners, PropertiesCard, Systems } from '../planning/PlanParts'
import { addUpdate, changeFile, draftRecord, newPitch, newPlan, setProperty } from '../planning/planWrite'
import PushChanges from '../planning/PushChanges'
import Tasks, { TaskList, tasksInWords } from '../planning/Tasks'
import { useAddLink, useOpenEditor, usePlanDraft, useStartDraft, useVersion } from '../planning/usePlanDraft'
import { useBriefs, usePlanning } from '../planning/usePlanning'
import StartWork from '../start/StartWork'
import Card, { Page } from '../ui/Card'
import Markdown from '../ui/Markdown'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { SystemShape, WorkShape } from '../ui/Shapes'
import { registerDraft, setDraftProject } from '../utils/draftStore'
import { breakthroughLink, fileLink, linkedPath } from '../utils/links'
import { showDraft } from '../utils/openVersion'
import type { AllWork, WorkItem } from '../utils/workItems'

const TABS = [['', 'Overview'], ['pitch', 'Pitch'], ['plan', 'Plan'], ['tasks', 'Tasks'], ['updates', 'Updates']] as const
const tone = (update: PlanUpdate) => update.going === 'stuck' ? 'bad' : update.going === 'at-risk' ? 'warning' : update.going ? 'good' : 'neutral'


function Project({ live, plans, work, whole, reload }: { live: ProjectPlan; plans: AllPlans; work: AllWork; whole: WholeCompany; reload: ReturnType<typeof usePlanning>['reload'] }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const copy = useCopy()
  const { name: by } = useProfile()
  const [params, setParams] = useSearchParams()
  const [starting, setStarting] = useState(false)
  const [linking, setLinking] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [opening, setOpening] = useState(false)

  const version = useVersion(live, plans.mine.projects, work)
  const { shown: project, current, goOn, editing } = version
  const start = useStartDraft()
  const addLink = useAddLink()
  const openEditor = useOpenEditor()
  const { path, open, system } = project
  const tab = TABS.find(([id]) => id === params.get('tab'))?.[0] ?? ''
  const single = path === open
  const inside = (file: string) => project.files.find(f => f.toLowerCase() === `${path}/${file}`.toLowerCase())
  // Folders without a readme or a pitch open on whatever document comes first.
  const named = /(^|\/)(readme|pitch|project)\.md$/i.test(open)
  const main = single || named ? open : `${path}/README.md`
  const pitch = inside('pitch.md') ?? (/\/(plan|updates)\.md$/i.test(open) ? undefined : open)
  const file = tab === 'pitch' ? pitch : tab === 'plan' ? inside('plan.md') : tab === 'updates' ? inside('updates.md') : tab === 'tasks' ? inside('tasks.md') : undefined
  const draft = usePlanDraft(project, file, reload)
  const briefs = useBriefs(whole, work, project.title)
  const breakthrough = plans.breakthroughs.find(b => partOf(project, b))
  const drafts = draftsOf(project, work, whole)
  const status = projectStatus(project)
  const worry = concern(project)
  const { latest } = project
  const tabLink = (id: string) => { const next = new URLSearchParams(params); next.delete('task'); if (id) next.set('tab', id); else next.delete('tab'); return `?${next.toString()}` }

  const taskLink = (key: string) => { const next = new URLSearchParams(params); next.set('tab', 'tasks'); next.set('task', key); return `?${next.toString()}` }

  const read = async (at: string | undefined) => {
    const r = at ? await window.api.fs.readFile(`${draft.from.folder}/${at}`) : null
    return r?.ok ? r.content ?? '' : ''
  }

  const here = { system: system.companyId ?? system.id, path, title: project.title }
  const recordPath = (title: string, branch: string) => {
    const slug = slugOf(title) || slugOf(branch)
    return `${path}/drafts/${project.linkedDrafts.some(l => l.path === `${path}/drafts/${slug}.md`) ? slugOf(branch) : slug}.md`
  }
  /** A draft in this system says it's part of the project in its own copy, so that's published together with the work. */
  const record = (branch: string, folder: string, title: string) => changeFile({ branch, folder }, recordPath(title, branch), source => source || draftRecord({ branch, title, by, started: today() }))

  /** What a new draft of this project starts with. */
  const inProject = (title: string) => async ({ branch, folder }: { branch: string; folder: string }) => { if (!single) await record(branch, folder, title) }
  const add = (link: PlanLink) => addLink(link, { item: project, version, path: main, change: draft.change, fill: inProject(`Link ${link.name}`.slice(0, 48)) })
  /** Make a document this project doesn't have yet, to fill in right here. */
  const write = (name: string, content: string) => void draft.change(project.from, `${path}/${name}`, source => source || content, `Start ${name}`)
  const makeEdits = async () => {
    if (opening) return
    setOpening(true)
    const title = `Edits to ${project.title}`.slice(0, 60)
    const made = await start(system, title, project.key)
    setOpening(false)
    if (made) version.show(made.branch)
  }
  const set = (key: string, value: string) => void draft.change(project.from, main, source => setProperty(source || `# ${project.title}\n`, key, value), `Change ${key} of ${project.title}`)
  const changeTasks = (before: PlanTask | null, after: PlanTask | null) => {
    let gone = false
    return draft.change(project.from, inside('tasks.md') ?? `${path}/tasks.md`, source => {
      const next = changeTask(source || newTasks(project.title), before, after)
      gone = next === null
      return next ?? source
    }, after ? `${before ? 'Change' : 'Add'} the task ${after.title}` : `Delete the task ${before?.title}`).then(ok => {
      if (gone) showToast('That task changed somewhere else. Look at it again, then make your change.')
      return ok && !gone
    })
  }
  const openLink = (from: string) => (link: string) => { const to = linkedPath(from, link); if (to) void navigate(fileLink(system.id, to)) }

  const startDraft = async (systemId: string, title: string) => {
    if (systemId === system.id) {
      const made = await start(system, title, project.key, inProject(title))
      if (!made) return null
      await openEditor(system, made.branch, file ?? open)
      return made
    }
    const where = whole.systems.find(s => s.id === systemId)!
    const made = await start(where, title, null)
    if (!made) return null
    setDraftProject(where.id, made.branch, here)
    showDraft(where.id, made.branch)
    void navigate(`/system/${where.id}`)
    return made
  }
  const link = async (item: WorkItem) => {
    if (item.mine && item.here && item.system.id === system.id) {
      const at = await window.api.drafts.open(system.folder, item.branch)
      const r = at.ok && at.folder ? await record(item.branch, at.folder, item.title) : { ok: false as const, error: `Couldn’t link the draft. ${at.error ?? ''}` }
      if (!r.ok) { showToast(r.error); return false }
      workChanged()
      await reload(system)
      return true
    }
    if (item.mine && item.here && item.number === undefined) {
      registerDraft(item.system.id, item.branch, item.title)
      setDraftProject(item.system.id, item.branch, here)
      workChanged()
      return true
    }
    if (!goOn) return false
    return draft.change(goOn.from, recordPath(item.title, item.branch), source => source || draftRecord({ branch: item.branch, title: item.title, system: item.system.id === system.id ? undefined : item.system.companyId ?? item.system.name, by: item.by, started: today() }))
  }
  // Someone else's draft is linked by a note in this project, and that takes a draft to write it in.
  const canLink = (i: WorkItem) => i.branch !== current?.branch && !drafts.some(d => d.kind === 'open' && d.key === i.key)
    && (!!goOn || (i.mine && i.here && (i.system.id === system.id || i.number === undefined)))

  const selectionActions = [{ label: 'Copy for Claude', run: (text: string) => void copy(partForClaude(project, text), 'Copied. Paste it into Claude.') }]
  const editButton = !editing && !goOn && <Button variant="primary" disabled={opening} onClick={() => void makeEdits()}>{opening ? 'Opening…' : 'Make edits'}</Button>
  const places = project.places.flatMap(p => p.open ?? [])

  return (
    <Page>
      <PageHeader
        title={project.title}
        crumbs={[{ label: 'Planning', to: '/planning' }, { label: 'Project' }]}
        shape={places.length === 1 ? <SystemShape color={places[0].color} icon={places[0].icon} size={40} label={places[0].name} /> : <WorkShape size={26} />}
        status={<Pill tone={status.tone}>{status.label}</Pill>}
        subtitle={breakthrough && <>Part of <Link className="plan-link-text" to={breakthroughLink(breakthrough.system.id, breakthrough.path)}>{breakthrough.title}</Link></>}
        actions={<><CopyForClaude text={async () => projectForClaude({ project, breakthrough, plan: await read(inside('plan.md')), drafts })} />{editButton}</>}
      />
      {project.description && <p className="plan-description">{project.description}</p>}
      <DraftBar
        version={version} onEditor={() => { if (current) void openEditor(system, current.branch, file ?? open) }}
        push={current && <PushChanges
          key={current.branch} system={system} current={current} draft={draft}
          onEditor={at => void openEditor(system, current.branch, at ?? file ?? open)}
          onPublished={async () => { await reload(system); version.leave(current.branch) }}
        />}
      />
      <div className="page-columns plan-columns">
        <div className="page-column">
          <nav className="page-tabs" aria-label="Project">
            {TABS.map(([id, label]) => <Link key={id} to={tabLink(id)} replace className={id === tab ? 'active' : ''} aria-current={id === tab ? 'page' : undefined}>{label}</Link>)}
          </nav>

          {tab === '' && (
            <>
              <section className="card plan-latest" aria-label="Latest update">
                <div className="card-head"><h2>Latest update {latest && <small>{latest.date ? longDate(latest.date) : latest.heading}</small>}</h2>{latest?.status && <Pill tone={tone(latest)}>{latest.status}</Pill>}</div>
                {latest ? <Markdown text={latest.body} onFile={openLink(`${path}/updates.md`)} /> : <p className="card-empty">{single ? 'This project is one document, so it has no updates. Give it a folder of its own to add them.' : 'No update yet.'}</p>}
                {latest?.confirmedBy && <footer><small>Confirmed by {latest.confirmedBy}</small></footer>}
              </section>
              {!single && (
                <Card title="Tasks" action={<Link className="quiet-link" to={tabLink('tasks')} replace>{project.tasks.length ? 'See all' : 'Open'}</Link>}>
                  <p className="card-empty">{project.tasks.length ? tasksInWords(project.tasks) : 'No tasks yet.'}</p>
                  {project.tasks.length > 0 && <TaskList tasks={project.tasks} whole={whole} linkTo={taskLink} />}
                </Card>
              )}
              <DraftsCard drafts={drafts} project={project} work={work} whole={whole} onLink={single ? undefined : () => setLinking(true)} onStart={goOn ? () => setStarting(true) : undefined} />
            </>
          )}

          {(tab === 'pitch' || tab === 'plan') && file && (
            <>
              {tab === 'plan' && <p className="plan-hint">Highlight any part of the plan to copy it for Claude.</p>}
              <PlanDocument draft={draft} path={file} selectionActions={tab === 'plan' ? selectionActions : undefined} />
            </>
          )}
          {tab === 'pitch' && !file && (
            <section className="card plan-start" aria-label="Pitch">
              <h2>No pitch yet</h2>
              <p>The pitch says what problem this solves and what will be different when it’s done.</p>
              {editing ? <Button variant="outline" onClick={() => write('pitch.md', newPitch(project.title))}>Write the pitch</Button> : editButton}
            </section>
          )}
          {tab === 'plan' && !file && (
            <section className="card plan-start" aria-label="Plan">
              <h2>No plan yet</h2>
              {single ? <p>This project is one document. Give it a folder of its own to add a plan.</p> : <>
                <p>The plan says how you’ll do it, what has to get done, and what isn’t part of it.</p>
                {editing ? <Button variant="outline" onClick={() => write('plan.md', newPlan(project.title))}>Write the plan</Button> : editButton}
              </>}
            </section>
          )}
          {tab === 'tasks' && (single
            ? <section className="card" aria-label="Tasks"><p className="card-empty">This project is one document. Give it a folder of its own to add tasks.</p></section>
            : file && draft.doc.clash ? <PlanDocument draft={draft} path={file} />
            : <Tasks
                key={current?.branch ?? 'live'} tasks={!file ? [] : draft.doc.body ? readTasks(draft.doc.body) : project.tasks} whole={whole} by={by} hasDraft={!!goOn}
                onChange={editing ? changeTasks : undefined} onFile={openLink(`${path}/tasks.md`)}
                open={params.get('task')} linkTo={taskLink} onOpen={key => setParams(new URLSearchParams((key === null ? tabLink('tasks') : taskLink(key)).slice(1)), { replace: true })}
                source={file ? draft.doc.body : ''} onSource={editing && file ? draft.doc.updateBody : undefined}
              />)}
          {tab === 'updates' && <Updates source={file ? draft.doc.body : ''} single={single} onAdd={editing && !single ? () => setUpdating(true) : undefined} onFile={openLink(`${path}/updates.md`)} />}
        </div>

        <aside className="page-column">
          <PropertiesCard hasDraft={!!goOn} onSet={editing ? set : undefined} rows={[
            { name: 'Status', value: <><Pill tone={status.tone}>{status.label}</Pill>{worry && <Pill tone={worry.tone}>{worry.label}</Pill>}</>, edit: { key: 'status', value: STATUS[project.status], options: STATUSES.map(id => STATUS[id]), required: true } },
            { name: 'Description', value: project.description, edit: { key: 'description', value: project.description ?? '', type: 'long', hint: 'What it is, in a sentence' } },
            { name: 'Breakthrough', value: breakthrough?.title ?? project.breakthrough, edit: { key: 'breakthrough', value: breakthrough?.id ?? project.breakthrough ?? '', options: plans.breakthroughs.map(b => b.id), labels: Object.fromEntries(plans.breakthroughs.map(b => [b.id, b.title])) } },
            { name: 'System', value: <Systems places={project.places} /> },
            { name: 'Owners', value: <Owners whole={whole} owners={project.owners} />, edit: { key: 'owner', value: project.owners.join(', '), hint: 'Put a comma between names' } },
            { name: 'Stage', value: project.stage, edit: { key: 'stage', value: project.stage ?? '', options: STAGES } },
            { name: 'Start', value: project.started && longDate(project.started), edit: { key: 'started', value: project.started ?? '', type: 'date' } },
            { name: 'End', value: project.ends && longDate(project.ends), edit: { key: 'ends', value: project.ends ?? '', type: 'date' } },
          ]}>
            <Link className="plan-files" to={fileLink(system.id, open)}>Open its files in {system.name}</Link>
          </PropertiesCard>
          <LinksCard links={project.links} onAdd={add} />
          <BriefsCard briefs={briefs} />
        </aside>
      </div>
      {starting && (
        <StartWork
          systems={[system, ...whole.systems.filter(s => s.id !== system.id)]} about={`It’s your own private copy, and it’s part of “${project.title}” from the start.`}
          onCreate={startDraft} onClose={() => setStarting(false)}
        />
      )}
      {updating && <NewUpdate onClose={() => setUpdating(false)} onAdd={u => draft.change(project.from, inside('updates.md') ?? `${path}/updates.md`, source => addUpdate(source, project.title, { ...u, date: today(), by }), `Add an update to ${project.title}`)} />}
      {linking && <LinkDraft items={work.items.filter(canLink)} onLink={link} onClose={() => setLinking(false)} />}
    </Page>
  )
}

/** Say how it's going. It becomes the newest entry in updates.md. */
function NewUpdate({ onAdd, onClose }: { onAdd: (update: { status: string; changed: string; next: string }) => Promise<boolean>; onClose: () => void }) {
  const [status, setStatus] = useState(GOING['on-track'])
  const [changed, setChanged] = useState('')
  const [next, setNext] = useState('')
  const [working, setWorking] = useState(false)
  const add = async () => {
    if (!changed.trim() || working) return
    setWorking(true)
    const ok = await onAdd({ status, changed, next })
    setWorking(false)
    if (ok) onClose()
  }
  return (
    <Modal isOpen onClose={onClose} maxWidth={540} title="Add an update" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!changed.trim() || working} onClick={() => void add()}>{working ? 'Adding…' : 'Add update'}</Button></>}>
      <div className="plan-new">
        <div><span>How is it going?</span><Select required label="How is it going?" value={status} options={Object.values(GOING)} onChange={setStatus} /></div>
        <label><span>What changed</span><textarea autoFocus rows={4} value={changed} onChange={e => setChanged(e.target.value)} /></label>
        <label><span>What’s next <small>Optional</small></span><textarea rows={2} value={next} onChange={e => setNext(e.target.value)} /></label>
      </div>
    </Modal>
  )
}

function Updates({ source, single, onAdd, onFile }: { source: string; single: boolean; onAdd?: () => void; onFile: (link: string) => void }) {
  const updates = readUpdates(source)
  return (
    <section className="card plan-updates" aria-label="Updates">
      <div className="card-head"><h2>Updates</h2>{onAdd && <Button variant="outline" onClick={onAdd}>Add an update</Button>}</div>
      {!updates.length && <p className="card-empty">{single ? 'This project is one document. Give it a folder of its own to add updates.' : 'No update yet.'}</p>}
      <ol>
        {updates.map((u, i) => (
          <li key={`${i} ${u.heading}`}>
            <h3>{u.date ? longDate(u.date) : u.heading}{u.status && <Pill tone={tone(u)}>{u.status}</Pill>}</h3>
            <Markdown text={u.body} onFile={onFile} />
            {u.confirmedBy && <small>Confirmed by {u.confirmedBy}</small>}
          </li>
        ))}
      </ol>
    </section>
  )
}

/** A project's page. */
export default function ProjectPage() {
  const { systemId = '', '*': path = '' } = useParams()
  const { whole, work, plans, reload } = usePlanning()
  if (!whole || !work || !plans) return <Page><p className="card-empty" role="status">Loading…</p></Page>
  const project = plans.projects.find(p => p.system.id === systemId && p.path === path)
  if (!project) return <Page><PageHeader title="This project isn’t here" subtitle="It may have been renamed, moved or deleted. Projects that aren’t published yet only show for the person who’s writing them." crumbs={[{ label: 'Planning', to: '/planning' }, { label: 'Project' }]} /></Page>
  return <Project key={project.key} live={project} plans={plans} work={work} whole={whole} reload={reload} />
}

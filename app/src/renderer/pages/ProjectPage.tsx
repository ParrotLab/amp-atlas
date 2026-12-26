import { useState } from 'react'
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom'
import { partOf, readUpdates, type PlanLink, type PlanUpdate } from '../../shared/planning/planning'
import Button from '../components/Button'
import { useToast } from '../components/Toast'
import { useCompanyNow } from '../hooks/useCompany'
import type { WholeCompany } from '../hooks/useEverySystem'
import { useCopy } from '../hooks/useCopy'
import { useProfile } from '../hooks/useProfile'
import { workChanged } from '../hooks/useWork'
import { DraftBar } from '../planning/DraftBar'
import DraftsCard, { LinkDraft } from '../planning/DraftsCard'
import {
  draftsOf, longDate, partForClaude, projectForClaude, projectStatus, slugOf, today, type AllPlans, type ProjectPlan,
} from '../planning/planItems'
import PlanDocument from '../planning/PlanDocument'
import { BriefsCard, CopyForClaude, LinksCard, Owners, PropertiesCard, Systems } from '../planning/PlanParts'
import { changeFile, draftRecord, newPitch, newPlan, newUpdates } from '../planning/planWrite'
import { useAddLink, useOpenEditor, usePlanDraft, useStartDraft, useVersion } from '../planning/usePlanDraft'
import { useBriefs, usePlanning } from '../planning/usePlanning'
import StartWork from '../start/StartWork'
import { Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { SystemShape, WorkShape } from '../ui/Shapes'
import { registerDraft, setDraftProject } from '../utils/draftStore'
import { breakthroughLink, fileLink } from '../utils/links'
import { showDraft } from '../utils/openVersion'
import type { AllWork, WorkItem } from '../utils/workItems'

const TABS = [['', 'Overview'], ['pitch', 'Pitch'], ['plan', 'Plan'], ['updates', 'Updates']] as const
const tone = (update: PlanUpdate) => update.going === 'stuck' ? 'bad' : update.going === 'at-risk' ? 'warning' : update.going ? 'good' : 'neutral'

/** What an update says, with its labels only where they help. */
export function UpdateText({ update }: { update: PlanUpdate }) {
  return <>{update.says.map((s, i) => <p key={i}>{s.label && s.label !== 'What changed' && <b>{s.label}: </b>}{s.text}</p>)}</>
}

function Project({ live, plans, work, whole, reload }: { live: ProjectPlan; plans: AllPlans; work: AllWork; whole: WholeCompany; reload: ReturnType<typeof usePlanning>['reload'] }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const copy = useCopy()
  const { name: by } = useProfile()
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  const [params] = useSearchParams()
  const [starting, setStarting] = useState(false)
  const [linking, setLinking] = useState(false)

  const version = useVersion(live, plans.mine.projects, work)
  const { shown: project, current, goOn } = version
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
  const file = tab === 'pitch' ? pitch : tab === 'plan' ? inside('plan.md') : tab === 'updates' ? inside('updates.md') : undefined
  const draft = usePlanDraft(project, file, reload)
  const briefs = useBriefs(whole, work, project.title)
  const breakthrough = plans.breakthroughs.find(b => partOf(project, b))
  const drafts = draftsOf(project, work, whole)
  const status = projectStatus(project)
  const { latest } = project
  const tabLink = (id: string) => { const next = new URLSearchParams(params); if (id) next.set('tab', id); else next.delete('tab'); return `?${next.toString()}` }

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
  /** Make a document this project doesn't have yet, and go on in it. */
  const write = async (name: string, content: string) => {
    if (goOn && await draft.change(goOn.from, `${path}/${name}`, source => source || content)) await openEditor(system, goOn.branch, `${path}/${name}`)
  }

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
  const startButton = !goOn && <Button variant={project.phase === 'completed' ? 'outline' : 'primary'} onClick={() => setStarting(true)}>Start a draft</Button>
  const places = project.places.flatMap(p => p.open ?? [])

  return (
    <Page>
      <PageHeader
        title={project.title}
        crumbs={[role === 'user' ? { label: 'Projects', to: '/work/projects' } : { label: 'Planning', to: '/planning' }, { label: 'Project' }]}
        shape={places.length === 1 ? <SystemShape color={places[0].color} icon={places[0].icon} size={40} label={places[0].name} /> : <WorkShape size={26} />}
        subtitle={breakthrough && <>Part of <Link className="plan-link-text" to={breakthroughLink(breakthrough.system.id, breakthrough.path)}>{breakthrough.title}</Link></>}
        actions={<><CopyForClaude text={async () => projectForClaude({ project, breakthrough, plan: await read(inside('plan.md')), drafts })} />{startButton}</>}
      />
      <DraftBar version={version} onEditor={() => { if (current) void openEditor(system, current.branch, file ?? open) }} />
      <div className="page-columns plan-columns">
        <div className="page-column">
          <nav className="page-tabs" aria-label="Project">
            {TABS.map(([id, label]) => <Link key={id} to={tabLink(id)} replace className={id === tab ? 'active' : ''} aria-current={id === tab ? 'page' : undefined}>{label}</Link>)}
          </nav>

          {tab === '' && (
            <>
              <section className="card plan-latest" aria-label="Latest update">
                <div className="card-head"><h2>Latest update {latest && <small>{latest.date ? longDate(latest.date) : latest.heading}</small>}</h2>{latest?.status && <Pill tone={tone(latest)}>{latest.status}</Pill>}</div>
                {latest ? <UpdateText update={latest} /> : <p className="card-empty">{single ? 'This project is one document, so it has no updates. Give it a folder of its own to add them.' : 'No update yet.'}</p>}
                {latest?.confirmedBy && <footer><small>Confirmed by {latest.confirmedBy}</small></footer>}
              </section>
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
              {goOn ? <Button variant="outline" onClick={() => void write('pitch.md', newPitch(project.title))}>Write the pitch</Button> : startButton}
            </section>
          )}
          {tab === 'plan' && !file && (
            <section className="card plan-start" aria-label="Plan">
              <h2>No plan yet</h2>
              {single ? <p>This project is one document. Give it a folder of its own to add a plan.</p> : <>
                <p>The plan says how you’ll do it, what has to get done, and what isn’t part of it.</p>
                {goOn ? <Button variant="outline" onClick={() => void write('plan.md', newPlan(project.title))}>Write the plan</Button> : startButton}
              </>}
            </section>
          )}
          {tab === 'updates' && <Updates source={draft.doc.body} single={single} onWrite={goOn && !file && !single ? () => void write('updates.md', newUpdates(project.title, today())) : undefined} />}
        </div>

        <aside className="page-column">
          <PropertiesCard inDraft={!!current} rows={[
            { name: 'Status', value: <Pill tone={status.tone}>{status.label}</Pill> },
            { name: 'Breakthrough', value: breakthrough?.title ?? project.breakthrough },
            { name: 'System', value: <Systems places={project.places} /> },
            { name: 'Owners', value: <Owners whole={whole} owners={project.owners} /> },
            { name: 'Stage', value: project.stage },
            { name: 'Started', value: project.started && longDate(project.started) },
            { name: 'Ends', value: project.ends && longDate(project.ends) },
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
      {linking && <LinkDraft items={work.items.filter(canLink)} onLink={link} onClose={() => setLinking(false)} />}
    </Page>
  )
}

function Updates({ source, single, onWrite }: { source: string; single: boolean; onWrite?: () => void }) {
  const updates = readUpdates(source)
  return (
    <section className="card plan-updates" aria-label="Updates">
      <div className="card-head"><h2>Updates</h2>{onWrite && <Button variant="outline" onClick={onWrite}>Start the updates</Button>}</div>
      {!updates.length && <p className="card-empty">{single ? 'This project is one document. Give it a folder of its own to add updates.' : 'No update yet.'}</p>}
      <ol>
        {updates.map((u, i) => (
          <li key={i}>
            <h3>{u.date ? longDate(u.date) : u.heading}{u.status && <Pill tone={tone(u)}>{u.status}</Pill>}</h3>
            <UpdateText update={u} />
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
  if (!project) return <Page><PageHeader title="This project isn’t here" subtitle="It may have been renamed, moved or deleted. Projects that aren’t published yet only show for the person who’s writing them." crumbs={[{ label: 'Projects', to: '/work/projects' }, { label: 'Project' }]} /></Page>
  return <Project key={project.key} live={project} plans={plans} work={work} whole={whole} reload={reload} />
}

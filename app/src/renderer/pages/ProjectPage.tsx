import { useState } from 'react'
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom'
import { confirmUpdate, partOf, readUpdates, STAGES, STATUS, type Going, type PlanUpdate } from '../../shared/planning/planning'
import Button from '../components/Button'
import { useToast } from '../components/Toast'
import { useCompanyNow } from '../hooks/useCompany'
import { nameOf, type WholeCompany } from '../hooks/useEverySystem'
import { useCopy } from '../hooks/useCopy'
import { useProfile } from '../hooks/useProfile'
import { workChanged } from '../hooks/useWork'
import { DraftBar, DraftButton } from '../planning/DraftBar'
import DraftsCard, { LinkDraft } from '../planning/DraftsCard'
import {
  draftsOf, isOverdue, isPerson, longDate, partForClaude, projectForClaude, projectStatus, slugOf, today, type AllPlans, type ProjectPlan,
} from '../planning/planItems'
import PlanDocument from '../planning/PlanDocument'
import {
  BriefsCard, CopyForClaude, DateProperty, Editing, LinksCard, NotSet, OwnersProperty, Pick, Property, SystemsProperty,
} from '../planning/PlanParts'
import { addUpdate, changeFile, draftRecord, newPitch, newPlan, setProperties, updateFrom, type PropertyChange, type UpdateAnswers, type UpdateKind } from '../planning/planWrite'
import { isUpdateTo, sendUpdate, updateBody, updateTitle, type Sending } from '../planning/sendUpdate'
import UpdateForm from '../planning/UpdateForm'
import { usePlanDraft, useStartDraft, useVersion } from '../planning/usePlanDraft'
import { useBriefs, usePlanning } from '../planning/usePlanning'
import StartWork from '../start/StartWork'
import Card, { Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { SystemShape, WorkShape } from '../ui/Shapes'
import { logCrumb } from '../utils/breadcrumb'
import { registerDraft, setDraftProject } from '../utils/draftStore'
import { breakthroughLink, fileLink } from '../utils/links'
import { rememberDraft } from '../utils/openVersion'
import type { AllWork, WorkItem } from '../utils/workItems'

const TABS = [['', 'Overview'], ['pitch', 'Pitch'], ['plan', 'Plan'], ['updates', 'Updates']] as const
type Asked = { kind: UpdateKind; going?: Going; ends?: string }

/** What an update says, with its labels only where they help. */
export function UpdateText({ update }: { update: PlanUpdate }) {
  return <>{update.says.map((s, i) => <p key={i}>{s.label && s.label !== 'What changed' && <b>{s.label}: </b>}{s.text}</p>)}</>
}

function Project({ live, plans, work, whole, reload }: { live: ProjectPlan; plans: AllPlans; work: AllWork; whole: WholeCompany; reload: ReturnType<typeof usePlanning>['reload'] }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const copy = useCopy()
  const { login, name } = useProfile()
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  const [params, setParams] = useSearchParams()
  const [asked, setAsked] = useState<Asked | null>(null)
  const [starting, setStarting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [linking, setLinking] = useState(false)

  const version = useVersion(live, plans.mine.projects, work)
  const { shown: project, current } = version
  const start = useStartDraft()
  const { path, open, system } = project
  const tab = TABS.find(([id]) => id === params.get('tab'))?.[0] ?? ''
  const single = path === open
  const inside = (file: string) => project.files.find(f => f.toLowerCase() === `${path}/${file}`.toLowerCase())
  // Folders without a readme or a pitch open on whatever document comes first.
  const named = /(^|\/)(readme|pitch|project)\.md$/i.test(open)
  const main = single || named ? open : `${path}/README.md`
  const pitch = inside('pitch.md') ?? (/\/(plan|updates)\.md$/i.test(open) ? undefined : open)
  const updatesPath = inside('updates.md') ?? `${path}/updates.md`
  const file = tab === 'pitch' ? pitch : tab === 'plan' ? inside('plan.md') : tab === 'updates' ? inside('updates.md') : undefined
  const draft = usePlanDraft(project, file, reload)
  const briefs = useBriefs(whole, work, project.title)
  const breakthrough = plans.breakthroughs.find(b => partOf(project, b))
  const drafts = draftsOf(project, work, whole)
  const status = projectStatus(project)
  const { latest } = project
  const mine = project.owners.some(o => isPerson(whole, o, login))
  const overdue = isOverdue(project)
  const by = name || login
  // Sent already, so writing the same thing again would only be in the way.
  const pending = current ? undefined : work.items.find(i => i.mine && i.number !== undefined && i.system.id === system.id && isUpdateTo(project.title, i.title))
  const tabLink = (id: string) => { const next = new URLSearchParams(params); if (id) next.set('tab', id); else next.delete('tab'); return `?${next.toString()}` }

  const read = async (at: string | undefined) => {
    if (!at) return ''
    await draft.doc.flush()
    const r = await window.api.fs.readFile(`${draft.from.folder}/${at}`)
    return r.ok ? r.content ?? '' : ''
  }
  const forProperties = (change: PropertyChange) => {
    // The pitch fills in what the main document leaves out, so something taken out has to go from both.
    const gone = Object.fromEntries(Object.entries(change).filter(([, value]) => value === null || !value.length))
    return [
      { path: main, edit: (source: string) => setProperties(source || `# ${project.title}\n`, change) },
      ...(pitch && pitch !== main && Object.keys(gone).length ? [{ path: pitch, edit: (source: string) => setProperties(source, gone) }] : []),
    ]
  }
  const set = (change: PropertyChange) => void draft.change(forProperties(change))
  const ask = (next: Asked) => { setAsked(next); if (tab) setParams(new URLSearchParams(tabLink('')), { replace: true }) }
  const saveUpdate = async (answers: UpdateAnswers) => {
    const { entry, change } = updateFrom(answers, { by, admin: role === 'admin', date: today() })
    // A plan that hasn't started stays planned when someone only writes about it.
    const same = answers.kind === 'progress' && (project.phase === 'planned' || project.phase === 'progress' && project.state !== 'paused')
    const files = [{ path: updatesPath, edit: (source: string) => addUpdate(source, project.title, entry) }, ...(same ? [] : forProperties(change))]
    if (current) return draft.change(files)
    return send(answers.kind, updateBody(answers.kind, project, entry, same ? [] : [answers.kind === 'more' && answers.ends ? 'end date' : 'status']), files)
  }
  const send = async (kind: Sending, body: string, files: { path: string; edit: (source: string) => string | null }[]): Promise<boolean> => {
    const r = await sendUpdate(system, { kind, title: updateTitle(kind, project.title, today()), body, files })
    if (!r.ok) { showToast(r.error); return false }
    logCrumb('sent a project update')
    const asked = r.asked.map(l => nameOf(whole.people, l))
    showToast(r.live ? 'Your update is live.' : r.problem ?? [asked.length ? `Sent. ${asked.join(' and ')} will see it in Atlas.` : 'Sent for approval.', r.why].filter(Boolean).join(' '))
    await reload(system)
    return true
  }
  const confirm = () => {
    const files = [{ path: updatesPath, edit: (source: string) => confirmUpdate(source, by) ?? source }]
    return current ? draft.change(files) : send('confirm', updateBody('confirm', project, null, []), files)
  }

  const setStatus = (picked: string) => {
    if (picked === 'Completed') ask({ kind: 'finish' })
    else if (picked === 'Stopped') ask({ kind: 'stop' })
    else if (picked === 'On track') ask({ kind: 'progress', going: 'on-track' })
    else if (picked === 'At risk') ask({ kind: 'progress', going: 'at-risk' })
    else if (picked === 'Stuck') ask({ kind: 'progress', going: 'stuck' })
    else set({ status: picked === 'Planned' ? STATUS.planned : picked === 'Paused' ? STATUS.paused : STATUS.progress })
  }
  const active = project.phase === 'progress' && project.state !== 'paused'
  const statuses = single ? ['Planned', 'In progress', 'Paused'] : active ? ['On track', 'At risk', 'Stuck', 'Paused', 'Planned', 'Completed', 'Stopped'] : ['Planned', 'In progress', 'Paused', 'Completed', 'Stopped'].filter(s => s !== status.label)

  const here = { system: system.companyId ?? system.id, path, title: project.title }
  const recordPath = (title: string, branch: string) => {
    const slug = slugOf(title) || slugOf(branch)
    return `${path}/drafts/${project.linkedDrafts.some(l => l.path === `${path}/drafts/${slug}.md`) ? slugOf(branch) : slug}.md`
  }
  /** A draft in this system says it's part of the project in its own copy, so that's published together with the work. */
  const record = (branch: string, folder: string, title: string) => changeFile({ branch, folder }, recordPath(title, branch), source => source || draftRecord({ branch, title, by, started: today() }))

  const startDraft = async (systemId: string, title: string) => {
    if (systemId === system.id) {
      const made = await start(system, title, project.key, async ({ branch, folder }) => { if (!single) await record(branch, folder, title) })
      if (!made) return null
      await reload(system)
      version.show(made.branch)
      return made
    }
    const where = whole.systems.find(s => s.id === systemId)!
    const made = await start(where, title, null)
    if (!made) return null
    setDraftProject(where.id, made.branch, here)
    rememberDraft(where.id, made.branch)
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
    return draft.change([{
      path: recordPath(item.title, item.branch),
      edit: source => source || draftRecord({ branch: item.branch, title: item.title, system: item.system.id === system.id ? undefined : item.system.companyId ?? item.system.name, by: item.by, started: today() }),
    }])
  }
  // Someone else's draft is linked by a note in this project, and that takes a draft to write it in.
  const canLink = (i: WorkItem) => i.branch !== current?.branch && !drafts.some(d => d.kind === 'open' && d.key === i.key)
    && (!!current || (i.mine && i.here && (i.system.id === system.id || i.number === undefined)))

  const selectionActions = [{ label: 'Copy for Claude', run: (text: string) => void copy(partForClaude(project, text), 'Copied. Paste it into Claude.') }]
  const draftButton = <DraftButton open={version.open} quiet={project.phase === 'completed'} onOpen={version.show} onStart={() => setStarting(true)} />
  const places = project.places.flatMap(p => p.open ?? [])

  return (
    <Page>
      <PageHeader
        title={project.title}
        crumbs={[role === 'user' ? { label: 'Work', to: '/work' } : { label: 'Planning', to: '/planning' }, { label: 'Project' }]}
        shape={places.length === 1 ? <SystemShape color={places[0].color} icon={places[0].icon} size={40} label={places[0].name} /> : <WorkShape size={26} />}
        subtitle={breakthrough && <>Part of <Link className="plan-link-text" to={breakthroughLink(breakthrough.system.id, breakthrough.path)}>{breakthrough.title}</Link></>}
        actions={<><CopyForClaude text={async () => projectForClaude({ project, breakthrough, plan: await read(inside('plan.md')), drafts })} />{!current && draftButton}</>}
      />
      {current && <DraftBar draft={current} published={version.published} onLive={() => version.show(null)} onEditor={() => void draft.openEditor(file ?? open)} onSend={() => void draft.openEditor(file ?? open, true)} />}
      <div className="page-columns plan-columns">
        <div className="page-column">
          <nav className="page-tabs" aria-label="Project">
            {TABS.map(([id, label]) => <Link key={id} to={tabLink(id)} replace className={id === tab ? 'active' : ''} aria-current={id === tab ? 'page' : undefined}>{label}</Link>)}
          </nav>

          {tab === '' && (
            <>
              {asked ? <UpdateForm key={`${asked.kind} ${asked.going} ${asked.ends}`} start={asked} sends={!current} onSave={saveUpdate} onClose={() => setAsked(null)} /> : overdue && !single && !pending && (
                <section className="plan-overdue" aria-label="Past its end date">
                  <p><b>This was due to end on {longDate(project.ends!)}.</b> What should happen?</p>
                  <Button variant="outline" onClick={() => ask({ kind: 'finish' })}>Finish it</Button>
                  <Button variant="outline" onClick={() => ask({ kind: 'more' })}>Ask for more time</Button>
                  <Button variant="outline" onClick={() => ask({ kind: 'stop' })}>Stop it</Button>
                </section>
              )}
              <section className="card plan-latest" aria-label="Latest update">
                <div className="card-head"><h2>Latest update {latest && <small>{latest.date ? longDate(latest.date) : latest.heading}</small>}</h2>{latest?.status && <Pill tone={latest.going === 'stuck' ? 'bad' : latest.going === 'at-risk' ? 'warning' : latest.going ? 'good' : 'neutral'}>{latest.status}</Pill>}</div>
                {latest ? <UpdateText update={latest} /> : <p className="card-empty">{single ? 'This project is one document, so it has no updates. Give it a folder of its own to add them.' : 'No update yet.'}</p>}
                {!single && (
                  <footer>
                    {latest && !latest.confirmedBy && mine && !pending && !latest.says.some(s => s.label === 'Decision')
                      && <Button variant="outline" disabled={confirming} onClick={() => { setConfirming(true); void confirm().finally(() => setConfirming(false)) }}>Looks right</Button>}
                    {!asked && !pending && <Button variant="outline" onClick={() => ask({ kind: 'progress', going: latest?.going ?? undefined })}>Write an update</Button>}
                    {pending ? (
                      <small role="status">You sent an update. It’s waiting for {pending.waitingOn.join(' and ') || 'approval'}. <Link className="plan-link-text" to={`/review/${system.id}/${pending.number}`}>See it</Link></small>
                    ) : latest && <small>{latest.confirmedBy ? `Confirmed by ${latest.confirmedBy}` : 'Nobody has confirmed this yet.'}</small>}
                  </footer>
                )}
              </section>
              <DraftsCard drafts={drafts} work={work} whole={whole} onLink={single ? undefined : () => setLinking(true)} onStart={version.open.length ? () => setStarting(true) : undefined} />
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
              {current ? <Button variant="primary" onClick={() => void draft.change([{ path: `${path}/pitch.md`, edit: source => source || newPitch(project.title) }])}>Write the pitch</Button> : draftButton}
            </section>
          )}
          {tab === 'plan' && !file && (
            <section className="card plan-start" aria-label="Plan">
              <h2>No plan yet</h2>
              {single ? <p>This project is one document. Give it a folder of its own to add a plan.</p> : <>
                <p>The plan says how you’ll do it, what has to get done, and what isn’t part of it.</p>
                {current ? <Button variant="primary" onClick={() => void draft.change([{ path: `${path}/plan.md`, edit: source => source || newPlan(project.title) }])}>Write the plan</Button> : draftButton}
              </>}
            </section>
          )}
          {tab === 'updates' && (
            <Updates source={draft.doc.body} single={single} onWrite={pending || single ? undefined : () => ask({ kind: 'progress', going: latest?.going ?? undefined })} />
          )}
        </div>

        <aside className="page-column">
          <Editing.Provider value={!!current}>
            <Card title="Properties">
              <dl className="plan-properties">
                <Property name="Status"><Pick label="Status" options={statuses} chosen={[status.label]} onPick={([picked]) => { if (picked) setStatus(picked) }}><Pill tone={status.tone}>{status.label}</Pill></Pick></Property>
                <Property name="Breakthrough">
                  <Pick label="Breakthrough" options={plans.breakthroughs.map(b => b.title)} chosen={breakthrough ? [breakthrough.title] : []} onPick={([picked]) => set({ breakthrough: plans.breakthroughs.find(b => b.title === picked)?.id ?? null })}>
                    {breakthrough?.title ?? project.breakthrough ?? <NotSet />}
                  </Pick>
                </Property>
                <Property name="System"><SystemsProperty whole={whole} places={project.places} onChange={systems => set({ systems })} /></Property>
                <Property name="Owners"><OwnersProperty whole={whole} owners={project.owners} onChange={owners => set({ owner: owners.join(', ') || null, owners: null })} /></Property>
                <Property name="Stage"><Pick label="Stage" options={STAGES} chosen={project.stage ? [project.stage] : []} onPick={([picked]) => set({ stage: picked ?? null })}>{project.stage ?? <NotSet />}</Pick></Property>
                <Property name="Started"><DateProperty label="Started" value={project.started} onChange={started => set({ started })} /></Property>
                <Property name="Ends"><DateProperty label="Ends" value={project.ends} onChange={ends => {
                  // Moving an end date that people were counting on needs a reason.
                  if (project.ends && active && !single && ends && ends > project.ends) ask({ kind: 'more', ends })
                  else set({ ends })
                }} /></Property>
              </dl>
              <Link className="plan-files" to={fileLink(system.id, open)}>Open its files in {system.name}</Link>
            </Card>
            <LinksCard links={project.links} onChange={links => set({ links })} />
          </Editing.Provider>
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
      <div className="card-head"><h2>Updates</h2>{onWrite && <Button variant="outline" onClick={onWrite}>Write an update</Button>}</div>
      {!updates.length && <p className="card-empty">{single ? 'This project is one document. Give it a folder of its own to add updates.' : 'No update yet.'}</p>}
      <ol>
        {updates.map((u, i) => (
          <li key={i}>
            <h3>{u.date ? longDate(u.date) : u.heading}{u.status && <Pill tone={u.going === 'stuck' ? 'bad' : u.going === 'at-risk' ? 'warning' : u.going ? 'good' : 'neutral'}>{u.status}</Pill>}</h3>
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
  if (!project) return <Page><PageHeader title="This project isn’t here" subtitle="It may have been renamed, moved or deleted. Projects that aren’t published yet only show for the person who’s writing them." crumbs={[{ label: 'Work', to: '/work' }, { label: 'Project' }]} /></Page>
  return <Project key={project.key} live={project} plans={plans} work={work} whole={whole} reload={reload} />
}

import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ANSWERS, partOf, progressOf, type Phase } from '../../shared/planning/planning'
import Button from '../components/Button'
import { useCompanyNow } from '../hooks/useCompany'
import type { WholeCompany } from '../hooks/useEverySystem'
import { useProfile } from '../hooks/useProfile'
import NewPlan from '../planning/NewPlan'
import {
  activeFor, breakthroughStatus, briefsNow, byStatus, concern, daysBetween, groupProjects, longDate, nameIn, ownedBy, shortDate, summaryOf, today, type AllPlans, type BreakthroughPlan, type GroupBy, type PlanGroup, type ProjectPlan,
} from '../planning/planItems'
import { NumberSource, OwnerShapes, PlaceShapes, useOpenBrief } from '../planning/PlanParts'
import ProjectTable, { Bar, StatusPill } from '../planning/ProjectTable'
import Timeline from '../planning/Timeline'
import { tasksInWords } from '../planning/Tasks'
import { useBriefs, usePlanning } from '../planning/usePlanning'
import { Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { SystemShape } from '../ui/Shapes'
import { breakthroughLink, projectLink } from '../utils/links'
import { count } from '../utils/when'
import type { AllWork } from '../utils/workItems'
import './Work.css'

type Show = 'list' | 'cards' | 'board' | 'timeline'
type Which = Phase | 'all' | 'not-set-up'
// How the person looked at it last, so coming back from a project shows the same thing.
let look: { show: Show; group: GroupBy | null; which: Which | null } = { show: 'list', group: null, which: null }
export const forgetLook = (): void => { look = { show: 'list', group: null, which: null } }

function Segments<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return <span className="plan-segments" role="group" aria-label={label}>{options.map(o => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}</span>
}

function BreakthroughCard({ b, projects, onOnly }: { b: BreakthroughPlan; projects: number; onOnly: () => void }) {
  const status = breakthroughStatus(b)
  const progress = progressOf(b)
  const aim = [b.target && (b.now ? `of ${b.target}` : `Aiming for ${b.target}`), b.by && b.phase !== 'completed' && `by ${shortDate(b.by)}`].filter(Boolean).join(' ')
  const about = [aim.replace(/^by/, 'By'), b.measure].filter(Boolean).join('. ')
  return (
    <li className="plan-breakthrough" title={b.places.length ? `For ${b.places.map(p => p.name).join(' and ')}` : 'For the whole company'}>
      <span className="plan-breakthrough-top"><Pill tone={status.tone}>{status.label}</Pill><PlaceShapes places={b.places} size={28} /></span>
      <h3><Link to={breakthroughLink(b.system.id, b.path)}>{b.title}</Link></h3>
      {b.question ? <>
        <strong className="words">{b.answer ?? ANSWERS[0]}</strong>
        <p>A question to answer{b.nextCheck && b.phase !== 'completed' ? `. Next check ${shortDate(b.nextCheck)}` : ', not a number to hit'}</p>
      </> : <>
        {b.now ? <strong>{b.now}</strong> : <strong className="words">No number yet</strong>}
        <Bar at={progress?.at ?? (b.phase === 'completed' ? 100 : 0)} goal={progress?.goal} done={b.phase === 'completed'} />
        <p>{about}</p>
        <NumberSource b={b} />
      </>}
      <button type="button" disabled={!projects} aria-label={`Show only the projects for ${b.title}`} onClick={onOnly}>{projects ? count(projects, 'project') : 'No projects yet'}</button>
    </li>
  )
}

const ProjectCard = ({ project, plans, whole }: { project: ProjectPlan; plans: AllPlans; whole: WholeCompany }) => {
  const part = plans.breakthroughs.find(b => partOf(project, b))
  return (
    <Link className="plan-card" to={projectLink(project.system.id, project.path)}>
      <span className="plan-breakthrough-top"><StatusPill project={project} /><PlaceShapes places={project.places} size={24} /></span>
      <b>{project.title}</b>
      <p>{project.description || summaryOf(project.latest) || 'No description yet.'}</p>
      {part && <small>{part.title}</small>}
      {project.tasks.length > 0 && <small className="plan-card-tasks">{tasksInWords(project.tasks)}</small>}
      <span className="plan-card-foot"><span className={concern(project)?.tone === 'bad' ? 'plan-late' : ''}>{project.started && project.ends ? `${shortDate(project.started)} to ${shortDate(project.ends)}` : project.ends ? `Ends ${shortDate(project.ends)}` : 'No end date'}</span><OwnerShapes owners={project.owners.map(o => nameIn(whole, o))} /></span>
    </Link>
  )
}

/** What to do first. An admin gets this week's leadership brief, and the next one once it's being written. A manager gets the updates they owe. */
function Banner({ whole, work, plans }: { whole: WholeCompany; work: AllWork; plans: AllPlans }) {
  const { login } = useProfile()
  const { current, next } = briefsNow(useBriefs(whole, work))
  const openBrief = useOpenBrief()
  if (current || next) {
    return (
      <div className="plan-banner">
        <b>{next ? `The ${longDate(next.date)} leadership brief is ready to look at` : `This week’s priorities are in the ${longDate(current!.date)} brief`}</b>
        <span>{next ? next.item!.number ? `It’s pull request ${next.item!.number}, and it isn’t published yet.` : 'It’s still a draft.' : 'It’s published, so this opens the Live Version.'}</span>
        {next && <button type="button" onClick={() => openBrief(next)}>Open the next brief</button>}
        {current && <button type="button" onClick={() => openBrief(current)}>See the current brief</button>}
      </div>
    )
  }
  const mine = plans.projects.filter(p => p.phase === 'progress' && p.state !== 'paused' && p.path !== p.open && ownedBy(whole, p, login))
  const quiet = mine.filter(p => !p.latest?.date || daysBetween(p.latest.date, today()) >= 7)
  if (!quiet.length) return null
  return <div className="plan-banner"><b>{quiet.length === 1 ? `${quiet[0].title} needs an update` : `${quiet.length} of your projects need an update`}</b><span>It’s been a week or more. Say how it’s going.</span><Link to={projectLink(quiet[0].system.id, quiet[0].path)}>{quiet.length === 1 ? 'Open it' : 'Open the first'}</Link></div>
}

const quarterAt = (quarter: string | null): number => { const [, q, year] = /Q([1-4])\D*(\d{4})/i.exec(quarter ?? '') ?? []; return q ? Number(year) * 4 + Number(q) : 0 }

/** Everything the company is trying to do, and how it's going. Everyone sees the systems they're in. */
export default function Planning() {
  const { whole, work, plans } = usePlanning()
  const { login } = useProfile()
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState(look)
  const [adding, setAdding] = useState<'project' | 'breakthrough' | null>(null)
  const change = (next: Partial<typeof look>) => { look = { ...look, ...next }; setView(look) }
  if (!whole || !work || !plans) return <Page><PageHeader title="Planning" /><p className="card-empty" role="status">Loading…</p></Page>

  const one = whole.systems.length === 1 ? whole.systems[0] : null
  const only = plans.breakthroughs.find(b => b.key === params.get('only'))
  const now = Math.max(0, ...plans.breakthroughs.filter(b => b.phase === 'progress').map(b => quarterAt(b.quarter))) || Math.max(0, ...plans.breakthroughs.map(b => quarterAt(b.quarter)))
  // Ones that finished in an earlier quarter are history.
  const shown = plans.breakthroughs.filter(b => b.phase !== 'completed' || !b.quarter || quarterAt(b.quarter) >= now)
  const all = only ? plans.projects.filter(p => partOf(p, only)) : plans.projects
  const setUp = all.filter(p => p.setUp)
  const inPhase = (which: Which) => which === 'all' ? all : which === 'not-set-up' ? all.filter(p => !p.setUp) : setUp.filter(p => p.phase === which)
  const which: Which = only ? 'all' : view.which ?? (inPhase('progress').length ? 'progress' : 'all')
  const projects = inPhase(which)
  const group: GroupBy = one && view.group === 'system' ? 'status' : view.group ?? (one || view.show === 'board' ? 'status' : 'system')
  // The board by status has a column for each one, so there's nothing to choose first.
  const every = view.show === 'board' && group === 'status'
  const nameOfGroup = (g: PlanGroup) => <span className="plan-group-name">{g.place && <SystemShape color={g.place.color} icon={g.place.icon} size={24} />}{g.name}<small>{g.projects.length}</small></span>
  const active = activeFor(whole, plans, login)
  const most = whole.planning?.mostActiveProjects ?? 5

  return (
    <Page>
      <PageHeader
        title="Planning"
        status={one && <span className="plan-named"><SystemShape color={one.color} icon={one.icon} size={30} />{one.name}</span>}
        actions={whole.systems.length > 0 && <>
          {role === 'admin' && <Button variant="outline" onClick={() => setAdding('breakthrough')}>New breakthrough</Button>}
          <Button variant="primary" onClick={() => setAdding('project')}>New project</Button>
        </>}
      />
      <Banner whole={whole} work={work} plans={plans} />
      <section aria-label="Breakthroughs" className="plan-section">
        <div className="plan-section-head"><h2>Breakthroughs{now ? ` for Q${(now - 1) % 4 + 1}` : ''}</h2>{shown.length > 0 && <small>Click one to open it, or its project count to see only those.</small>}</div>
        {shown.length ? (
          <ul className="plan-breakthroughs">
            {shown.map(b => <BreakthroughCard key={b.key} b={b} projects={plans.projects.filter(p => partOf(p, b)).length} onOnly={() => setParams({ only: b.key }, { replace: true })} />)}
          </ul>
        ) : <p className="card plan-nothing">No breakthroughs yet. {role === 'admin' ? 'Add the few big changes you want this quarter, and projects can say which one they’re for.' : 'They show up here once leadership has chosen them.'}</p>}
      </section>
      <section aria-label="Projects" className="plan-section">
        <div className="plan-section-head">
          <h2>Projects</h2>
          {!only && !every && <Segments<Which> label="Which projects" value={which} onChange={next => change({ which: next })}
            options={([['progress', 'In progress'], ['planned', 'Planned'], ['completed', 'Completed'], ...(setUp.length < all.length ? [['not-set-up', 'Not set up'] as const] : []), ['all', 'All']] as const).map(([value, label]) => ({ value, label: `${label} ${inPhase(value).length}` }))} />}
        </div>
        <div className="plan-look">
          <span>Show as</span>
          <Segments<Show> label="Show as" value={view.show} onChange={show => change({ show })} options={[{ value: 'list', label: 'List' }, { value: 'cards', label: 'Cards' }, { value: 'board', label: 'Board' }, { value: 'timeline', label: 'Timeline' }]} />
          <span>Group by</span>
          <Segments<GroupBy> label="Group by" value={group} onChange={next => change({ group: next })} options={[...(one ? [] : [{ value: 'system' as const, label: 'System' }]), { value: 'status', label: 'Status' }, { value: 'breakthrough', label: 'Breakthrough' }, { value: 'owner', label: 'Owner' }]} />
        </div>
        {only && <p className="plan-only" role="status">Only showing <b>{only.title}</b><Link to={breakthroughLink(only.system.id, only.path)}>Open it</Link><button type="button" onClick={() => setParams({}, { replace: true })}>Show all</button></p>}
        {which === 'not-set-up' && !every && <p className="plan-hint">These folders don’t say who owns them, how they’re going or what they’re for. Open one and press “Make edits” to fill that in, and it moves to the right list.</p>}
        {active > most && <p className="plan-hint">You own {active} projects in progress. {most} is the most that usually works well.</p>}
        {view.show === 'board' && (every || projects.length > 0) ? (
          <div className="board plan-board">
            {(every ? byStatus(setUp) : groupProjects(projects, group, plans, whole)).map(g => (
              <section key={g.name} className="board-column" aria-label={g.name}>
                <h2>{g.place && <SystemShape color={g.place.color} icon={g.place.icon} size={18} />}{g.name}<small>{g.projects.length}</small></h2>
                <ul>{g.projects.map(p => <li key={p.key}><ProjectCard project={p} plans={plans} whole={whole} /></li>)}</ul>
              </section>
            ))}
          </div>
        ) : !projects.length ? <p className="card plan-nothing">{plans.projects.length ? 'No projects here.' : 'No projects yet. Start one with New project.'}</p>
          : view.show === 'timeline' ? <Timeline groups={groupProjects(projects, group, plans, whole)} heading={nameOfGroup} />
          : groupProjects(projects, group, plans, whole).map(g => view.show === 'cards'
            ? <section key={g.name} aria-label={g.name} className="plan-group"><h3>{nameOfGroup(g)}</h3><div className="plan-cards">{g.projects.map(p => <ProjectCard key={p.key} project={p} plans={plans} whole={whole} />)}</div></section>
            : <section key={g.name} aria-label={g.name} className="card plan-group"><ProjectTable projects={g.projects} plans={plans} whole={whole} heading={nameOfGroup(g)} columns={['status', ...(group === 'system' ? [] : ['system' as const]), ...(group === 'breakthrough' ? [] : ['breakthrough' as const]), 'starts', 'ends', 'owner']} /></section>)}
      </section>
      {adding && <NewPlan kind={adding} systems={whole.systems} plans={plans} forBreakthrough={adding === 'project' ? only?.id : undefined} onClose={() => setAdding(null)} />}
    </Page>
  )
}

import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { partOf, progressOf, type Phase } from '../../shared/planning/planning'
import Button from '../components/Button'
import { useCompanyNow } from '../hooks/useCompany'
import type { WholeCompany } from '../hooks/useEverySystem'
import { useProfile } from '../hooks/useProfile'
import NewPlan from '../planning/NewPlan'
import {
  activeFor, breakthroughStatus, byStatus, daysBetween, groupProjects, isPerson, longDate, shortDate, summaryOf, today, type AllPlans, type BreakthroughPlan, type GroupBy, type ProjectPlan,
} from '../planning/planItems'
import { OwnerShapes, PlaceShapes, useOpenBrief } from '../planning/PlanParts'
import ProjectTable, { Bar, StatusPill } from '../planning/ProjectTable'
import { useBriefs, usePlanning } from '../planning/usePlanning'
import { Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { SystemShape } from '../ui/Shapes'
import { breakthroughLink, projectLink } from '../utils/links'
import { count } from '../utils/when'
import type { AllWork } from '../utils/workItems'
import './Work.css'

type Show = 'list' | 'cards' | 'board'
type Which = Phase | 'all' | 'not-set-up'
// How the person looked at it last, so coming back from a project shows the same thing.
let look: { show: Show; group: GroupBy | null; which: Which | null } = { show: 'list', group: null, which: null }
export const forgetLook = (): void => { look = { show: 'list', group: null, which: null } }

function Segments<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return <span className="plan-segments" role="group" aria-label={label}>{options.map(o => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}</span>
}

/** What a breakthrough's card says instead of a number when it doesn't have one. */
const wordFor = (b: BreakthroughPlan) => b.phase === 'completed' ? 'Done' : b.phase === 'planned' ? 'Not started' : b.target ? 'No number yet' : 'No answer yet'

function BreakthroughCard({ b, projects, onOnly }: { b: BreakthroughPlan; projects: number; onOnly: () => void }) {
  const status = breakthroughStatus(b)
  const progress = progressOf(b)
  const aim = [b.target && (b.now ? `of ${b.target}` : `Aiming for ${b.target}`), b.by && b.phase !== 'completed' && `by ${shortDate(b.by)}`].filter(Boolean).join(' ')
  const about = [aim.replace(/^by/, 'By'), b.measure].filter(Boolean).join('. ')
  return (
    <li className="plan-breakthrough">
      <span className="plan-breakthrough-top"><Pill tone={status.tone}>{status.label}</Pill><PlaceShapes places={b.places} size={28} /></span>
      <h3><Link to={breakthroughLink(b.system.id, b.path)}>{b.title}</Link></h3>
      {b.now ? <strong>{b.now}</strong> : <strong className="words">{wordFor(b)}</strong>}
      <Bar at={progress?.at ?? (b.phase === 'completed' ? 100 : 0)} goal={progress?.goal} done={b.phase === 'completed'} />
      <p>{about || (b.phase === 'completed' ? '' : 'A question to answer, not a number to hit')}</p>
      <button type="button" disabled={!projects} aria-label={`Show only the projects for ${b.title}`} onClick={onOnly}>{projects ? count(projects, 'project') : 'No projects yet'}</button>
    </li>
  )
}

const ProjectCard = ({ project, plans }: { project: ProjectPlan; plans: AllPlans }) => {
  const part = plans.breakthroughs.find(b => partOf(project, b))
  return (
    <Link className="plan-card" to={projectLink(project.system.id, project.path)}>
      <span className="plan-breakthrough-top"><StatusPill project={project} /><PlaceShapes places={project.places} size={24} /></span>
      <b>{project.title}</b>
      <p>{summaryOf(project.latest) || 'No update yet.'}</p>
      {part && <small>{part.title}</small>}
      <span className="plan-card-foot"><span>{project.ends ? `Ends ${shortDate(project.ends)}` : 'No end date'}</span><OwnerShapes owners={project.owners} /></span>
    </Link>
  )
}

/** The one thing to do first. An admin gets the newest leadership brief, and a manager their own updates. */
function Banner({ whole, work, plans }: { whole: WholeCompany; work: AllWork; plans: AllPlans }) {
  const { login } = useProfile()
  const [brief] = useBriefs(whole, work)
  const openBrief = useOpenBrief()
  if (brief && daysBetween(brief.date, today()) <= 2) {
    return <div className="plan-banner"><b>The {longDate(brief.date)} leadership brief is ready</b><span>It opens in the editor.</span><button type="button" onClick={() => openBrief(brief)}>Open the brief</button></div>
  }
  const mine = plans.projects.filter(p => p.phase === 'progress' && p.state !== 'paused' && p.path !== p.open && p.owners.some(o => isPerson(whole, o, login)))
  const written = mine.find(p => p.latest && !p.latest.confirmedBy && !p.latest.says.some(s => s.label === 'Decision'))
  if (written) return <div className="plan-banner"><b>The update for {written.title} is ready</b><span>Check that it’s right.</span><Link to={projectLink(written.system.id, written.path)}>Read it</Link></div>
  const quiet = mine.filter(p => !p.latest?.date || daysBetween(p.latest.date, today()) >= 7)
  if (!quiet.length) return null
  return <div className="plan-banner"><b>{quiet.length === 1 ? `${quiet[0].title} needs an update` : `${quiet.length} of your projects need an update`}</b><span>It’s been a week or more.</span><Link to={projectLink(quiet[0].system.id, quiet[0].path)}>{quiet.length === 1 ? 'Write it' : 'Start with the first'}</Link></div>
}

const quarterAt = (quarter: string | null): number => { const [, q, year] = /Q([1-4])\D*(\d{4})/i.exec(quarter ?? '') ?? []; return q ? Number(year) * 4 + Number(q) : 0 }

/** Everything the company is trying to do, and how it's going. Managers see the systems they're in. */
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
  const group: GroupBy = one && view.group === 'system' ? 'status' : view.group ?? (one ? 'status' : 'system')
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
          {!only && view.show !== 'board' && <Segments<Which> label="Which projects" value={which} onChange={next => change({ which: next })}
            options={([['progress', 'In progress'], ['planned', 'Planned'], ['completed', 'Completed'], ...(setUp.length < all.length ? [['not-set-up', 'Not set up'] as const] : []), ['all', 'All']] as const).map(([value, label]) => ({ value, label: `${label} ${inPhase(value).length}` }))} />}
        </div>
        <div className="plan-look">
          <span>Show as</span>
          <Segments<Show> label="Show as" value={view.show} onChange={show => change({ show })} options={[{ value: 'list', label: 'List' }, { value: 'cards', label: 'Cards' }, { value: 'board', label: 'Board' }]} />
          {view.show !== 'board' && <>
            <span>Group by</span>
            <Segments<GroupBy> label="Group by" value={group} onChange={next => change({ group: next })} options={[...(one ? [] : [{ value: 'system' as const, label: 'System' }]), { value: 'status', label: 'Status' }, { value: 'breakthrough', label: 'Breakthrough' }]} />
          </>}
        </div>
        {only && <p className="plan-only" role="status">Only showing <b>{only.title}</b><Link to={breakthroughLink(only.system.id, only.path)}>Open it</Link><button type="button" onClick={() => setParams({}, { replace: true })}>Show all</button></p>}
        {which === 'not-set-up' && view.show !== 'board' && <p className="plan-hint">These folders don’t say who owns them, how they’re going or what they’re for. Open one to fill that in, and it moves to the right list.</p>}
        {active > most && <p className="plan-hint">You own {active} projects in progress. {most} is the most that usually works well.</p>}
        {view.show === 'board' ? (
          <div className="board plan-board">
            {byStatus(setUp).map(g => (
              <section key={g.name} className="board-column" aria-label={g.name}>
                <h2>{g.name}<small>{g.projects.length}</small></h2>
                <ul>{g.projects.map(p => <li key={p.key}><ProjectCard project={p} plans={plans} /></li>)}</ul>
              </section>
            ))}
          </div>
        ) : projects.length ? groupProjects(projects, group, plans).map(g => {
          const heading = <span className="plan-group-name">{g.place && <SystemShape color={g.place.color} icon={g.place.icon} size={24} />}{g.name}<small>{g.projects.length}</small></span>
          return view.show === 'cards'
            ? <section key={g.name} aria-label={g.name} className="plan-group"><h3>{heading}</h3><div className="plan-cards">{g.projects.map(p => <ProjectCard key={p.key} project={p} plans={plans} />)}</div></section>
            : <section key={g.name} aria-label={g.name} className="card plan-group"><ProjectTable projects={g.projects} plans={plans} heading={heading} columns={['status', ...(group === 'system' ? [] : ['system' as const]), ...(group === 'breakthrough' ? [] : ['breakthrough' as const]), 'ends', 'owner']} /></section>
        }) : <p className="card plan-nothing">{plans.projects.length ? 'No projects here.' : 'No projects yet. Start one with New project.'}</p>}
      </section>
      {adding && <NewPlan kind={adding} systems={whole.systems} plans={plans} forBreakthrough={adding === 'project' ? only?.id : undefined} onClose={() => setAdding(null)} />}
    </Page>
  )
}

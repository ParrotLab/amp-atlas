import { useState } from 'react'
import { Link, Navigate, NavLink, useNavigate, useParams } from 'react-router-dom'
import type { PlaybookRuns } from '../../shared/api/types'
import AskClaudeButton from '../ask/AskClaudeButton'
import Button from '../components/Button'
import { managerOf, nameOf, useEverySystem, type OpenSystem, type WholeCompany } from '../hooks/useEverySystem'
import { useMetrics } from '../hooks/useMetrics'
import { useWork } from '../hooks/useWork'
import FocusMap from '../map/FocusMap'
import { MetricCards, MetricsTab } from '../system/Metrics'
import NewDraftButton from '../system/NewDraftButton'
import { RunsIt } from '../system/Names'
import { PlaybookTable, usePlaybookRuns } from '../system/PlaybookTable'
import { ProjectRow, WorkRow } from '../system/WorkRow'
import Card, { Filters, Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import { AgentShape, PersonShape, PlaybookShape, SubSystemShape, SystemShape } from '../ui/Shapes'
import { agentLink, fileLink, mapLink, personLink, subSystemLink } from '../utils/links'
import { howRun } from '../utils/runGroups'
import { count, when } from '../utils/when'
import type { AllWork } from '../utils/workItems'
import './SubSystem.css'

const FEW = 4

/** A person by name, linked when they're in the company's people list. */
export function PersonLine({ whole, who, note }: { whole: WholeCompany; who: string; note: string }) {
  const known = whole.people.find(p => p.login.toLowerCase() === who.toLowerCase())
  const inside = <><PersonShape name={nameOf(whole.people, who)} size={32} /><span className="row-text"><b>{nameOf(whole.people, who)}</b><small>{note}</small></span></>
  return known ? <Link className="row" to={personLink(known.login)}>{inside}</Link> : <div className="row">{inside}</div>
}

interface TabProps { whole: WholeCompany; system: OpenSystem; id: string; work: AllWork | null; runs: PlaybookRuns[] | null }

function Overview({ whole, system, id, work, runs }: TabProps) {
  const groups = howRun(system.contents, id)
  const manager = managerOf(system, id)
  const owners = [...new Set(system.contents.playbooks.filter(p => p.subSystem === id).flatMap(p => p.owner ?? []))]
    .filter(o => nameOf(whole.people, o) !== nameOf(whole.people, manager ?? ''))
  const gates = system.companyId ? whole.gates.filter(g => g.systems.includes(system.companyId!)) : []
  const flying = work?.items.filter(i => i.system.id === system.id && i.subSystems.includes(id)) ?? []
  const projects = work?.projects.filter(p => p.system.id === system.id && p.subSystem === id && p.state !== 'done') ?? []
  const agents = groups.filter(g => g.agent).length
  const total = system.contents.playbooks.filter(p => p.subSystem === id).length

  return (
    <div className="page-columns">
      <Card title="How it runs" flush action={<small>{count(agents, 'agent')} · {count(total, 'playbook')}</small>}>
        {groups.length === 0 && <p className="card-empty" style={{ padding: '0 18px 18px' }}>No playbooks here yet.</p>}
        {groups.map(g => {
          const head = (
            <>
              {g.agent ? <AgentShape state="idle" size={28} /> : <PlaybookShape runBy={g.key === 'people' ? 'person' : 'system'} size={14} />}
              <span className="row-text"><b>{g.name}</b><small>{g.note}</small></span>
            </>
          )
          return (
            <div className="runs-group" key={g.key}>
              {g.agent ? <Link className="runs-head" to={agentLink(system.id, g.agent.id)}>{head}</Link> : <div className="runs-head">{head}</div>}
              <PlaybookTable system={system} playbooks={g.playbooks} label={g.name} runs={runs} />
            </div>
          )
        })}
      </Card>
      <div className="page-column">
        <Card title="People">
          {manager ? <PersonLine whole={whole} who={manager} note="Runs it and approves its drafts" /> : <p className="card-empty">Nobody is set as its manager.</p>}
          {owners.map(o => <PersonLine key={o} whole={whole} who={o} note="Owns playbooks here" />)}
        </Card>
        {gates.length > 0 && (
          <Card title="Always needs approval">
            {gates.map(g => <div className="row" key={g.name}><span className="row-text"><b>{g.name}</b><small>{g.approvers.map(a => nameOf(whole.people, a)).join(', ')}</small></span></div>)}
          </Card>
        )}
        <Card title="Work in flight" action={<Link className="quiet-link" to={subSystemLink(system.id, id, 'work')}>All work</Link>}>
          {!work ? <p className="card-empty">Loading…</p> : flying.length + projects.length === 0 && <p className="card-empty">Nothing is in progress.</p>}
          {flying.slice(0, FEW).map(i => <WorkRow key={i.key} item={i} place={false} />)}
          {projects.slice(0, FEW).map(p => <ProjectRow key={p.key} project={p} />)}
        </Card>
      </div>
    </div>
  )
}

function Playbooks({ system, id, runs }: TabProps) {
  const navigate = useNavigate()
  const groups = howRun(system.contents, id)
  const [show, setShow] = useState('all')
  const all = system.contents.playbooks.filter(p => p.subSystem === id)
  const shown = groups.find(g => g.key === show)?.playbooks ?? all
  return (
    <>
      <Filters label="Run by" value={show} onChange={setShow} options={[{ value: 'all', label: `All ${all.length}` }, ...groups.map(g => ({ value: g.key, label: `${g.name} ${g.playbooks.length}` }))]} />
      <PlaybookTable system={system} playbooks={shown} label="Playbooks" runBy runs={runs} />
      <div><Button onClick={() => void navigate(`/system/${system.id}?new=playbook&in=${encodeURIComponent(id)}`)}>+ New playbook</Button></div>
    </>
  )
}

function WorkTab({ system, id, work }: TabProps) {
  if (!work) return <p className="card-empty" role="status">Loading…</p>
  const open = work.items.filter(i => i.system.id === system.id && i.subSystems.includes(id))
  const projects = work.projects.filter(p => p.system.id === system.id && p.subSystem === id)
  const published = work.published.filter(p => p.system.id === system.id && p.subSystems.includes(id))
  return (
    <div className="page-column">
      <Card title="Open">
        {open.length === 0 && <p className="card-empty">No drafts or reviews here right now.</p>}
        {open.map(i => <WorkRow key={i.key} item={i} place={false} />)}
      </Card>
      <Card title="Projects">
        {projects.length === 0 && <p className="card-empty">No projects here yet.</p>}
        {projects.map(p => <ProjectRow key={p.key} project={p} />)}
      </Card>
      <Card title="Published in the last 30 days">
        {published.length === 0 && <p className="card-empty">Nothing was published here.</p>}
        {published.map(p => (
          <div className="row" key={p.key}><PersonShape name={p.by} size={26} /><span className="row-text"><b>{p.title}</b><small>{p.by} · {when(p.at)} · {count(p.files.length, 'file')}</small></span></div>
        ))}
      </Card>
    </div>
  )
}

/** Everything about one sub-system: how it runs, who runs it, its playbooks and its work. */
export default function SubSystem() {
  const { systemId = '', subId = '', tab = '' } = useParams()
  const whole = useEverySystem()
  const work = useWork(whole)
  const navigate = useNavigate()
  const system = whole?.systems.find(s => s.id === systemId)
  const sub = system?.contents.subSystems.find(s => s.id === subId)
  const numbers = useMetrics(system ? [system] : [])
  const runs = usePlaybookRuns(system)
  if (!whole) return <Page><p className="card-empty" role="status">Loading…</p></Page>
  // It was renamed or removed since this link was made.
  if (!system || !sub) return <Navigate to={`/system/${systemId}`} replace />

  const manager = managerOf(system, sub.id)
  const playbooks = system.contents.playbooks.filter(p => p.subSystem === sub.id).length
  const open = work?.items.filter(i => i.system.id === system.id && i.subSystems.includes(sub.id)).length ?? 0
  const metrics = numbers.read(system, sub.id)?.metrics ?? []
  const props = { whole, system, id: sub.id, work, runs }
  const link = (to = '') => subSystemLink(system.id, sub.id, to)

  return (
    <Page>
      <PageHeader
        crumbs={[{ label: 'Company map', to: '/map' }, { label: system.name, to: mapLink(system.id), shape: <SystemShape color={system.color} icon={system.icon} size={12} /> }, { label: sub.name }]}
        shape={<SubSystemShape color={system.color} size={44} />}
        title={sub.name}
        subtitle={manager && <RunsIt whole={whole} who={manager} />}
        actions={
          <>
            <Button onClick={() => void navigate(mapLink(system.id, sub.id))}>Show on map</Button>
            <AskClaudeButton name={sub.name} about={{ system: system.companyId ?? undefined, subSystem: sub.id }} />
            {sub.readme && <Button onClick={() => void navigate(fileLink(system.id, sub.readme!))}>Read about it</Button>}
            <NewDraftButton systems={[system]} />
          </>
        }
      />
      <nav className="page-tabs" aria-label={sub.name}>
        <NavLink end to={link()}>Overview</NavLink>
        <NavLink to={link('map')}>Map</NavLink>
        {metrics.length > 0 && <NavLink to={link('metrics')}>Metrics</NavLink>}
        <NavLink to={link('playbooks')}>Playbooks {playbooks}</NavLink>
        <NavLink to={link('work')}>Work {open || ''}</NavLink>
        <Link to={`/system/${system.id}`}>Files ↗</Link>
      </nav>
      {tab === 'map' ? <div className="sub-map"><FocusMap system={system} people={whole.people} only={sub.id} /></div>
        : tab === 'playbooks' ? <Playbooks {...props} />
        : tab === 'work' ? <WorkTab {...props} />
        : tab === 'metrics' ? <MetricsTab metrics={metrics} problem={numbers.problem(system)} />
        : <>{metrics.length > 0 && <MetricCards metrics={metrics} />}<Overview {...props} /></>}
    </Page>
  )
}

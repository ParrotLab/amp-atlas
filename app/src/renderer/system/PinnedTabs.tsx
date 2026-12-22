import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import { managerOf, nameOf, useEverySystem, type OpenSystem } from '../hooks/useEverySystem'
import { useMetrics } from '../hooks/useMetrics'
import { useWork } from '../hooks/useWork'
import FocusMap from '../map/FocusMap'
import Card, { Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import { AgentShape, PersonShape, SystemShape } from '../ui/Shapes'
import { agentLink } from '../utils/links'
import { count } from '../utils/when'
import HealthCard from './HealthCard'
import { MetricCards } from './Metrics'
import SubSystemGrid from './SubSystemGrid'
import { ProjectRow, WorkRow } from './WorkRow'
import './PinnedTabs.css'

const FEW = 5

/** The system as a tree, with the open file pointed out. */
export function SystemMapTab({ system, openFile }: { system: OpenSystem; openFile?: string }) {
  const people = useEverySystem()?.people ?? []
  const navigate = useNavigate()
  const { subSystems, agents, playbooks } = system.contents
  return (
    <section className="system-tab" aria-label="Map">
      <header className="system-tab-head">
        <h2>{system.name}</h2>
        <small>{count(subSystems.length, 'sub-system')} · {count(agents.length, 'agent')} · {count(playbooks.length, 'playbook')}</small>
        <Button size="sm" onClick={() => void navigate('/map')}>Company map</Button>
      </header>
      <div className="system-tab-map"><FocusMap key={openFile} system={system} people={people} openFile={openFile} /></div>
    </section>
  )
}

/** The system at a glance: its sub-systems, what's waiting, what's moving, and what needs fixing. */
export function SystemOverviewTab({ system, files }: { system: OpenSystem; files: string[] }) {
  const whole = useEverySystem()
  const work = useWork(whole)
  const people = whole?.people ?? []
  const manager = managerOf(system)
  const others = useMemo(() => (whole?.systems ?? []).filter(s => s.id !== system.id).map(s => ({ name: s.name, system: s.contents })), [whole, system.id])
  const items = work?.items.filter(i => i.system.id === system.id) ?? []
  const waiting = items.filter(i => i.state === 'review' || i.state === 'ready')
  const moving = items.filter(i => !waiting.includes(i))
  const projects = work?.projects.filter(p => p.system.id === system.id && !p.state) ?? []
  const { agents, subSystems } = system.contents
  const metrics = useMetrics([system]).read(system, null)

  return (
    <Page>
      <PageHeader
        title={system.name} shape={<SystemShape color={system.color} icon={system.icon} size={40} />} subtitle={system.about?.summary}
        actions={manager && <span className="people-line"><span><PersonShape name={nameOf(people, manager)} size={22} />{nameOf(people, manager)} runs it</span></span>}
      />
      {metrics && <MetricCards metrics={metrics.metrics} />}
      {subSystems.length > 0 && <Card title="Sub-systems"><SubSystemGrid place={false} owned={subSystems.map(s => ({ system, id: s.id }))} /></Card>}
      <div className="half-columns">
        <Card title="Waiting on a person" action={waiting.length > FEW && <Link className="quiet-link" to="/work">See all {waiting.length}</Link>}>
          {!work ? <p className="card-empty" role="status">Loading…</p> : work.offline ? <p className="card-empty" role="status">Atlas couldn’t reach GitHub, so some reviews may be missing.</p>
            : waiting.length === 0 && <p className="card-empty">Nothing is waiting for a review.</p>}
          {waiting.slice(0, FEW).map(i => <WorkRow key={i.key} item={i} place={false} />)}
        </Card>
        <Card title="Drafts and projects" action={<Link className="quiet-link" to="/work">All work</Link>}>
          {!work ? <p className="card-empty" role="status">Loading…</p> : moving.length + projects.length === 0 && <p className="card-empty">Nothing is in progress.</p>}
          {moving.slice(0, FEW).map(i => <WorkRow key={i.key} item={i} place={false} />)}
          {projects.slice(0, Math.max(0, FEW - moving.length)).map(p => <ProjectRow key={p.key} project={p} />)}
        </Card>
      </div>
      {agents.length > 0 && (
        <Card title="Agents">
          <div className="owns">
            {agents.map(a => (
              <Link className="row" key={a.id} to={agentLink(system.id, a.id)}>
                <AgentShape state="idle" size={26} /><span className="row-text"><b>{a.name}</b><small>{count(a.playbooks.length, 'playbook')}</small></span>
              </Link>
            ))}
          </div>
        </Card>
      )}
      <HealthCard system={system} files={files} others={others} />
    </Page>
  )
}

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import { managerOf, useEverySystem, type OpenSystem } from '../hooks/useEverySystem'
import { useMetrics } from '../hooks/useMetrics'
import { useProfile } from '../hooks/useProfile'
import { useServer } from '../hooks/useServer'
import { useWork } from '../hooks/useWork'
import { KINDS } from '../inbox/kinds'
import FocusMap from '../map/FocusMap'
import Card, { Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { AgentShape, SystemShape } from '../ui/Shapes'
import { agentLink } from '../utils/links'
import { count } from '../utils/when'
import { MetricCards } from './Metrics'
import MetricSteps from './MetricSteps'
import { RunsIt } from './Names'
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

/** The system at a glance: its sub-systems, what's waiting on someone, and its projects. */
export function SystemOverviewTab({ system }: { system: OpenSystem }) {
  const whole = useEverySystem()
  const work = useWork(whole)
  const manager = managerOf(system)
  // Whoever runs the system sees what waits on anyone. Everyone else sees their own.
  const { login } = useProfile()
  const everyone = useServer(system.companyId ? 'systemInbox' : null, [system.companyId ?? ''], 60_000)
  const inbox = useServer('inbox', [{ group: 'needs-me', limit: 50, ...(system.companyId && { system: system.companyId }) }], 60_000)
  const reviews = work?.items.filter(i => i.system.id === system.id && (i.state === 'review' || i.state === 'ready')) ?? []
  // The drafts are in the reviews already, with everyone they wait on.
  const asked = (everyone.value ?? inbox.value)?.items.filter(i => i.system === system.companyId && i.type !== 'review_draft') ?? []
  const waiting = reviews.length + asked.length
  const projects = work?.projects.filter(p => p.system.id === system.id && !p.state) ?? []
  // The ones people are working on come first.
  projects.sort((a, b) => b.drafts - a.drafts)
  const [all, setAll] = useState(false)
  const shown = all ? projects : projects.slice(0, FEW)
  const { agents, subSystems } = system.contents
  const metrics = useMetrics([system]).read(system, null)

  return (
    <Page>
      <PageHeader
        title={system.name} shape={<SystemShape color={system.color} icon={system.icon} size={40} />} subtitle={system.about?.summary}
        actions={whole && manager && <RunsIt whole={whole} who={manager} />}
      />
      {metrics ? <MetricCards metrics={metrics.metrics} /> : <MetricSteps system={system} />}
      {subSystems.length > 0 && <Card title="Sub-systems"><SubSystemGrid place={false} owned={subSystems.map(s => ({ system, id: s.id }))} /></Card>}
      <Card title="Waiting in an inbox" action={waiting > FEW * 2 && <Link className="quiet-link" to="/work">All work</Link>}>
        {!work ? <p className="card-empty" role="status">Loading…</p> : work.offline ? <p className="card-empty" role="status">Atlas couldn’t reach GitHub, so some reviews may be missing.</p>
          : waiting === 0 && <p className="card-empty">Nothing is waiting for anyone.</p>}
        {asked.slice(0, FEW).map(i => (
          <Link className="row" key={i.id} to={`/inbox/${encodeURIComponent(i.id)}`}>
            <span className="system-tab-kind">{KINDS[i.type].icon}</span>
            <span className="row-text"><b>{i.title}</b><small>{KINDS[i.type].label}{i.from.name && ` · from ${i.from.name}`}</small></span>
            <Pill tone="brand">{i.asked.some(p => p.login.toLowerCase() === login.toLowerCase()) || !i.asked.length ? 'Your inbox' : i.asked.map(p => p.name).join(', ')}</Pill>
          </Link>
        ))}
        {reviews.slice(0, FEW).map(i => <WorkRow key={i.key} item={i} place={false} />)}
      </Card>
      <Card title="Active projects" action={projects.length > shown.length ? <button type="button" className="quiet-link" onClick={() => setAll(true)}>Show all {projects.length}</button> : undefined}>
        {!work ? <p className="card-empty" role="status">Loading…</p> : projects.length === 0 && <p className="card-empty">No projects are in progress.</p>}
        {shown.map(p => <ProjectRow key={p.key} project={p} />)}
      </Card>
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
    </Page>
  )
}

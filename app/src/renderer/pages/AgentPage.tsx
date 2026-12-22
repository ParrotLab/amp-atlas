import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import AskClaudeButton from '../ask/AskClaudeButton'
import Button from '../components/Button'
import { managerOf, nameOf, useEverySystem } from '../hooks/useEverySystem'
import { useWork } from '../hooks/useWork'
import { AgentControls, RightNow, RunLog, useAgentNow } from '../operations/AgentRuns'
import { SubSystemRing } from '../system/Metrics'
import { PlaybookTable } from '../system/PlaybookTable'
import { WorkRow } from '../system/WorkRow'
import Card, { Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { AgentShape, PersonShape, SystemShape } from '../ui/Shapes'
import { agentSubSystem } from '../utils/describeFile'
import { fileLink, mapLink, subSystemLink } from '../utils/links'
import { agentState } from '../utils/runWords'
import { toolNames } from '../utils/tools'
import { count } from '../utils/when'
import { subSystemName } from '../utils/workItems'
import './People.css'

/** What one agent does, where it works, and what it can use. All of it comes from the agent's own file. */
export default function AgentPage() {
  const { systemId = '', agentId = '' } = useParams()
  const navigate = useNavigate()
  const whole = useEverySystem()
  const work = useWork(whole)
  const system = whole?.systems.find(s => s.id === systemId)
  const agent = system?.contents.agents.find(a => a.id === agentId)
  const now = useAgentNow(system?.companyId ?? null, agentId)
  if (!whole) return <Page><p className="card-empty" role="status">Loading…</p></Page>
  if (!system || !agent) return <Navigate to="/people" replace />

  const subId = agentSubSystem(agent, system.contents)
  const subName = subSystemName(system, subId)
  const manager = managerOf(system, subId)
  const playbooks = system.contents.playbooks.filter(p => agent.playbooks.includes(p.id))
  const missing = agent.playbooks.filter(id => !playbooks.some(p => p.id === id))
  const tools = toolNames(agent.tools)
  const changes = work?.items.filter(i => i.system.id === system.id && i.subSystems.includes(subId ?? '')) ?? []

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Company map', to: '/map' }, { label: system.name, to: mapLink(system.id), shape: <SystemShape color={system.color} size={12} /> },
          ...subId && subName ? [{ label: subName, to: subSystemLink(system.id, subId), shape: <SubSystemRing system={system} id={subId} size={13} /> }] : [],
          { label: agent.name },
        ]}
        shape={<AgentShape state={agentState(now.agent?.lastRun?.status)} size={64} />}
        title={agent.name}
        status={<><Pill tone="brand">Agent</Pill>{now.agent?.paused && <Pill>Paused</Pill>}</>}
        subtitle={manager && <span className="people-line"><span><PersonShape name={nameOf(whole.people, manager)} size={20} />{nameOf(whole.people, manager)} manages it</span></span>}
        actions={<><AskClaudeButton name={agent.name} about={{ system: system.companyId ?? undefined, agent: agent.id }} /><Button onClick={() => void navigate(fileLink(system.id, agent.path))}>Open its instructions</Button><AgentControls now={now} /></>}
      />
      {agent.description && <p className="agent-about">{agent.description}</p>}
      <div className="page-columns">
        <div className="page-column">
          <Card title="Playbooks it runs" flush action={<small>{count(playbooks.length, 'playbook')}</small>}>
            <PlaybookTable system={system} playbooks={playbooks} label="Playbooks it runs" />
          </Card>
          <RunLog now={now} />
          {missing.length > 0 && (
            <Card title="Playbooks Atlas can’t find">
              <p className="card-empty">Its instructions name {count(missing.length, 'playbook')} that {missing.length === 1 ? 'isn’t' : 'aren’t'} in {system.name}. They may have been renamed.</p>
              {missing.map(id => <div className="row" key={id}><span className="row-text"><b>{id}</b></span></div>)}
            </Card>
          )}
          {changes.length > 0 && <Card title={`Work in ${subName}`}>{changes.map(i => <WorkRow key={i.key} item={i} place={false} />)}</Card>}
        </div>
        <div className="page-column">
          <RightNow now={now} />
          <Card title="Works in">
            <Link className="row" to={mapLink(system.id)}><SystemShape color={system.color} size={22} /><span className="row-text"><b>{system.name}</b></span></Link>
            {subId && subName && <Link className="row" to={subSystemLink(system.id, subId)}><SubSystemRing system={system} id={subId} size={22} /><span className="row-text"><b>{subName}</b>{manager && <small>{nameOf(whole.people, manager)} runs it</small>}</span></Link>}
          </Card>
          <Card title="Trust level">
            {agent.runMode ? (
              <>
                <div className="steps">
                  <span className={agent.runMode === 'interactive' ? 'on here' : 'on'}>With a person</span>
                  <span className={agent.runMode === 'autonomous' ? 'on here' : ''}>By itself</span>
                </div>
                <p className="card-empty">Changes to its instructions and playbooks still go through a draft and a review.</p>
              </>
            ) : <p className="card-empty">Its instructions don’t say whether it runs by itself.</p>}
          </Card>
          <Card title="Tools">
            {tools.length ? <div className="chips">{tools.map(t => <Pill key={t}>{t}</Pill>)}</div> : <p className="card-empty">Its instructions don’t list any, so it can use everything Claude has there.</p>}
          </Card>
        </div>
      </div>
    </Page>
  )
}

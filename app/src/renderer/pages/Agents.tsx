import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import type { Agent as AgentNow, Job } from '../../shared/api/types'
import type { Agent } from '../../shared/system/readSystem'
import { useCompanyNow } from '../hooks/useCompany'
import { managerOf, nameOf, useEverySystem, type OpenSystem } from '../hooks/useEverySystem'
import { useServer } from '../hooks/useServer'
import { PeopleFrame, Pick } from '../operations/Frame'
import { StatusPill } from '../operations/RunTable'
import { AgentName, PersonName } from '../system/Names'
import DataTable, { type Column } from '../ui/DataTable'
import Pill from '../ui/Pill'
import { AgentShape, PersonShape } from '../ui/Shapes'
import { ago, dayClock } from '../utils/clock'
import { agentSubSystem } from '../utils/describeFile'
import { agentLink } from '../utils/links'
import { agentState, isOver } from '../utils/runWords'
import { placeOf } from '../utils/workItems'

const SOON = 15_000

interface Row { system: OpenSystem; agent: Agent; subSystem: string | null; owner: string | null; now?: AgentNow; nextAt?: string }

function RightNow({ now, nextAt }: Row) {
  const run = now?.lastRun
  if (run && !isOver(run.status)) return <Link className="job-last" to={`/operations/runs/${run.id}`}><StatusPill status={run.status} /></Link>
  if (now?.paused) return <Pill>Paused</Pill>
  return nextAt ? <>Next: {dayClock(nextAt)}</> : <span className="ops-quiet">Nothing planned</span>
}

function LastRun({ now }: Row) {
  const run = now?.lastRun
  if (!run) return <span className="ops-quiet">Hasn’t run yet</span>
  return (
    <Link className="job-last" to={`/operations/runs/${run.id}`}>
      {isOver(run.status) ? <><StatusPill status={run.status} /><small>{ago(run.createdAt)}</small></> : <small>Started {ago(run.startedAt ?? run.createdAt)}</small>}
    </Link>
  )
}

/** The next time a schedule starts this agent. */
const nextOf = (jobs: Job[] | null, system: string | null, agent: string): string | undefined =>
  jobs?.flatMap(j => j.system === system && j.agent === agent && j.nextAt ? [j.nextAt] : []).sort((a, b) => Date.parse(a) - Date.parse(b))[0]

/** Every agent, where it works, who looks after it and what it's doing. For admins, from Settings. */
export default function Agents() {
  const navigate = useNavigate()
  const whole = useEverySystem()
  const sees = useCompanyNow()?.membership.person.role === 'admin'
  const now = useServer(sees ? 'agents' : null, [{}], SOON).value
  const jobs = useServer(sees ? 'jobs' : null, [{}], SOON).value
  const [systemId, setSystemId] = useState('')

  const rows = whole?.systems.filter(s => !systemId || s.id === systemId).flatMap(system => system.contents.agents.map((agent): Row => {
    const subSystem = agentSubSystem(agent, system.contents)
    const known = now?.find(a => a.system === system.companyId && a.id === agent.id)
    return { system, agent, subSystem, owner: known?.owner ?? managerOf(system, subSystem), now: known, nextAt: nextOf(jobs, system.companyId, agent.id) }
  })) ?? []

  const columns: Column<Row>[] = [
    {
      key: 'agent', header: 'Agent', width: '36%', cell: ({ system, agent, now }) => (
        <span className="agent-cell">
          <AgentShape state={agentState(now?.lastRun?.status)} size={28} />
          <span><AgentName system={system} agent={agent} className="job-name" />{agent.description && <small title={agent.description}>{agent.description}</small>}</span>
        </span>
      ),
    },
    { key: 'where', header: 'Where', cell: r => placeOf(r.system, r.subSystem ? [r.subSystem] : []) },
    { key: 'owner', header: 'Looked after by', cell: r => r.owner ? <span className="name-cell"><PersonShape name={nameOf(whole!.people, r.owner)} size={20} /><PersonName whole={whole!} who={r.owner} /></span> : <span className="ops-quiet">Nobody yet</span> },
    // Without a server, nobody knows what they're doing.
    ...now ? [
      { key: 'now', header: 'Right now', cell: (r: Row) => <RightNow {...r} /> },
      { key: 'last', header: 'Last run', cell: (r: Row) => <LastRun {...r} /> },
    ] : [],
  ]

  if (!sees) return <Navigate to="/" replace />
  return (
    <PeopleFrame>
      {!whole ? <p className="card-empty" role="status">Loading…</p> : (
        <>
          {whole.systems.length > 1 && (
            <div className="ops-filters">
              <Pick label="System" all="All systems" value={systemId} options={whole.systems.map(s => [s.id, s.name])} onChange={setSystemId} />
            </div>
          )}
          <div className="ops-table">
            <DataTable label="Agents" rows={rows} rowKey={r => `${r.system.id} ${r.agent.id}`} empty="No agents here yet." onOpen={r => void navigate(agentLink(r.system.id, r.agent.id))} columns={columns} />
          </div>
        </>
      )}
    </PeopleFrame>
  )
}

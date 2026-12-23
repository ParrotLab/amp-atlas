import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { RunQuery } from '../../shared/api/calls'
import type { Page, RunStatus, RunSummary, RunType } from '../../shared/api/types'
import { useCompanyNow } from '../hooks/useCompany'
import { usePlaces, type Places } from '../hooks/usePlaces'
import { usePages, useServer } from '../hooks/useServer'
import DataTable from '../ui/DataTable'
import Pill from '../ui/Pill'
import { MayBeOld, NoAnswerYet } from '../ui/ServerState'
import { AgentShape, PersonShape } from '../ui/Shapes'
import { ago, clockDay, daysAgo, took } from '../utils/clock'
import { agentState, startedBy, STATUS, TYPE } from '../utils/runWords'
import Frame, { Pick, PickSystem, Stat } from './Frame'
import { AgentLink, PlaceLinks } from './PlaceLinks'

const SOON = 15_000
const MOST = 200 // the most the server gives at once
export const PERIODS: [string, string][] = [['0', 'Today'], ['6', 'Last 7 days'], ['29', 'Last 30 days'], ['89', 'Last 90 days']]
/** Midnight on the first day, so the same choice asks for the same thing all day. */
export const sinceOf = (period: string): string | undefined => period ? daysAgo(Number(period)).toISOString() : undefined

const NO_AGENT: Record<RunType, string> = { agent_session: 'Not known', prompt_step: 'None (one prompt)', script: 'None (script)' }

export const StatusPill = ({ status }: { status: RunStatus }) => <Pill tone={STATUS[status].tone}>{STATUS[status].label}</Pill>

export function StartedBy({ by }: { by: RunSummary['startedBy'] }) {
  return <span className="name-cell">{by.kind === 'person' && <PersonShape name={by.name ?? '?'} size={20} />}{by.kind === 'agent' && <AgentShape state="idle" size={13} />}{startedBy(by)}</span>
}

const durationOf = (r: RunSummary): string => !r.startedAt ? '' : r.status === 'failed' && r.try > 1 ? `${r.try} tries` : took(r.startedAt, r.endedAt)

export function RunTable({ runs, places, empty, short }: { runs: RunSummary[]; places: Places; empty: string; short?: boolean }) {
  const navigate = useNavigate()
  return (
    <DataTable
      label="Runs" rows={runs} rowKey={r => r.id} empty={empty} onOpen={r => void navigate(`/operations/runs/${r.id}`)}
      columns={[
        { key: 'work', header: 'Work', cell: r => <><b>{r.title}</b>{r.step && r.status === 'running' && <small>{r.step.number && r.step.total ? `Step ${r.step.number} of ${r.step.total}: ` : ''}{r.step.name}</small>}</> },
        ...short ? [] : [
          { key: 'agent', header: 'Agent', cell: (r: RunSummary) => r.agent ? <span className="name-cell"><AgentShape state={agentState(r.status)} size={13} /><AgentLink places={places} system={r.system} id={r.agent} /></span> : <span className="ops-quiet">{NO_AGENT[r.type]}</span> },
          { key: 'system', header: 'System', cell: (r: RunSummary) => <PlaceLinks places={places} system={r.system} subSystem={r.subSystem} /> },
          { key: 'type', header: 'Type', cell: (r: RunSummary) => <span className="ops-quiet no-wrap">{TYPE[r.type]}</span> },
        ],
        { key: 'by', header: 'Started by', cell: r => <StartedBy by={r.startedBy} /> },
        { key: 'status', header: 'Status', cell: r => <StatusPill status={r.status} /> },
        { key: 'at', header: 'Started', cell: r => <span className="no-wrap">{clockDay(r.startedAt ?? r.createdAt)}</span> },
        { key: 'took', header: 'Took', cell: r => <span className="no-wrap">{durationOf(r)}</span> },
      ]}
    />
  )
}

const many = (page: Page<unknown> | null): string => page ? `${page.items.length}${page.next ? '+' : ''}` : '–'

function Now({ system }: { system: string }) {
  const of = (status: RunStatus, since?: string): RunQuery => ({ status, limit: MOST, ...(since && { since }), ...(system && { system }) })
  const today = sinceOf('0')
  const running = useServer('runs', [of('running')], SOON).value
  const waiting = useServer('runs', [of('waiting')], SOON).value
  const failed = useServer('runs', [of('failed', today)], SOON).value
  const budget = useServer('runs', [of('stopped_at_budget', today)], SOON).value
  const done = useServer('runs', [of('done', today)], SOON).value
  const oldest = waiting?.next ? null : waiting?.items.at(-1)
  return (
    <div className="stats">
      <Stat name="Running now" value={many(running)} />
      <Stat name="Waiting on a person" value={many(waiting)} note={oldest && `oldest: ${ago(oldest.createdAt)}`} />
      <Stat name="Failed today" value={many(failed)} note={!!budget?.items.length && `and ${many(budget)} stopped at budget`} />
      <Stat name="Finished today" value={many(done)} />
    </div>
  )
}

/** Every time AI did some work, newest first. */
export default function Runs() {
  const [params] = useSearchParams()
  const company = useCompanyNow()?.membership.company
  const places = usePlaces()
  const [period, setPeriod] = useState(params.get('agent') || params.get('job') ? '29' : '0')
  const [system, setSystem] = useState(params.get('system') ?? '')
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [by, setBy] = useState('')
  // These come from an agent's page or a job.
  const agent = params.get('agent') ?? ''
  const job = params.get('job') ?? ''
  const [narrow, setNarrow] = useState(!!(agent || job))

  const runs = usePages('runs', {
    since: sinceOf(period), ...(system && { system }), ...(type && { type: type as RunType }), ...(status && { status: status as RunStatus }),
    ...(by && { startedBy: by as RunSummary['startedBy']['kind'] }), ...(narrow && agent && { agent }), ...(narrow && job && { job }),
  }, SOON)
  const filtered = system || type || status || by || narrow

  return (
    <Frame subtitle={`Every time AI does work${company ? ` for ${company}` : ''}, whoever or whatever started it.`}>
      {!runs.value ? <NoAnswerYet of={runs} /> : (
        <>
          <MayBeOld of={runs} />
          <div className="ops-filters">
            <Pick label="When" value={period} options={PERIODS} onChange={setPeriod} />
            <PickSystem places={places} value={system} onChange={setSystem} />
            <Pick label="Type" all="All types" value={type} options={Object.entries(TYPE)} onChange={setType} />
            <Pick label="Status" all="All statuses" value={status} options={Object.entries(STATUS).map(([k, s]) => [k, s.label])} onChange={setStatus} />
            <Pick label="Started by" all="Started by anyone" value={by} options={[['system', 'A schedule or another app'], ['person', 'A person'], ['agent', 'An agent']]} onChange={setBy} />
            {narrow && <button type="button" className="filter" aria-pressed="true" onClick={() => setNarrow(false)}>Only {agent ? places.agent(system, agent).name : `the job “${job}”`} ✕</button>}
          </div>
          <Now system={system} />
          <div className="ops-table">
            <RunTable runs={runs.value} places={places} empty={filtered ? 'Nothing with these filters.' : period === '0' ? 'Nothing has run yet today.' : 'Nothing ran in this period.'} />
            {runs.more && <button type="button" className="show-more" onClick={runs.more}>Show more</button>}
          </div>
          <p className="ops-note">Agent session: an agent works through one or more playbooks. Prompt step: one AI call inside an automation. Script: code with no AI.</p>
        </>
      )}
    </Frame>
  )
}

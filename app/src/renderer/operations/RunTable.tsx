import { Link, useNavigate } from 'react-router-dom'
import type { RunStatus, RunSummary } from '../../shared/api/types'
import type { Places } from '../hooks/usePlaces'
import DataTable from '../ui/DataTable'
import Pill from '../ui/Pill'
import { AgentShape, PersonShape } from '../ui/Shapes'
import { clock, dayClock, took } from '../utils/clock'
import { isOver, money, startedBy, STATUS, TYPE } from '../utils/runWords'
import { AgentLink, PlaceLinks } from './PlaceLinks'

export const StatusPill = ({ status }: { status: RunStatus }) => <Pill tone={STATUS[status].tone}>{STATUS[status].label}</Pill>

export function StartedBy({ by }: { by: RunSummary['startedBy'] }) {
  return <span className="name-cell">{by.kind === 'person' && <PersonShape name={by.name ?? '?'} size={20} />}{by.kind === 'agent' && <AgentShape state="idle" size={13} />}{startedBy(by)}</span>
}

/** Such as “Kitchen › Baking · Oven agent”, each with a link to its page. Work with no agent says what it was. */
export const RunPlace = ({ run, places }: { run: RunSummary; places: Places }) => (
  <>
    <PlaceLinks places={places} system={run.system} subSystem={run.subSystem} />
    {' · '}
    {run.agent ? <AgentLink places={places} system={run.system} id={run.agent} /> : TYPE[run.type]}
  </>
)

const durationOf = (r: RunSummary): string => !r.startedAt ? '' : r.status === 'failed' && r.try > 1 ? `${r.try} tries` : took(r.startedAt, r.endedAt)
const costOf = (r: RunSummary) => r.usage?.costUsd == null ? <span className="ops-quiet">Not reported</span> : money(r.usage.costUsd)

interface RunTableProps {
  runs: RunSummary[]
  places: Places
  empty: string
  label?: string
  /** For a page that's already about the job or the agent. Only the run's name: the rest is on the run's page. */
  short?: boolean
  /** For a list that already says which day it is. */
  oneDay?: boolean
}

export default function RunTable({ runs, places, empty, label = 'Runs', short, oneDay }: RunTableProps) {
  const navigate = useNavigate()
  // Only admins get what a run cost.
  const costs = runs.some(r => r.usage)
  // The same in every group, so the columns line up down the page.
  const wide = (width: string) => short ? undefined : width
  return (
    <DataTable
      label={label} rows={runs} rowKey={r => r.id} empty={empty} onOpen={r => void navigate(`/operations/runs/${r.id}`)}
      columns={[
        {
          key: 'run', header: 'Run', width: wide('36%'), cell: r => <>
            <Link className="job-name" to={`/operations/runs/${r.id}`}>{r.title}</Link>
            {!short && <small><RunPlace run={r} places={places} /></small>}
            {!short && r.step && !isOver(r.status) && <small>{r.step.number && r.step.total ? `Step ${r.step.number} of ${r.step.total}: ` : ''}{r.step.name}</small>}
            {!short && r.error && <small className="job-problem job-about" title={r.error}>{r.error}</small>}
          </>,
        },
        { key: 'by', header: 'Started by', width: wide('15%'), cell: r => <StartedBy by={r.startedBy} /> },
        { key: 'status', header: 'Status', width: wide('18%'), cell: r => <StatusPill status={r.status} /> },
        { key: 'at', header: 'Started', width: wide('14%'), cell: r => <span className="no-wrap">{(oneDay ? clock : dayClock)(r.startedAt ?? r.createdAt)}</span> },
        { key: 'took', header: 'Took', width: wide('8%'), cell: r => <span className="no-wrap">{durationOf(r)}</span> },
        ...costs ? [{ key: 'cost', header: 'Cost', cell: costOf }] : [],
      ]}
    />
  )
}

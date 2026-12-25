import { Link, useNavigate } from 'react-router-dom'
import type { PlaybookRuns, RunStatus } from '../../shared/api/types'
import type { Playbook } from '../../shared/system/readSystem'
import { useCompanyNow } from '../hooks/useCompany'
import type { OpenSystem } from '../hooks/useEverySystem'
import { useServer } from '../hooks/useServer'
import DataTable, { type Column } from '../ui/DataTable'
import HoverCard from '../ui/HoverCard'
import Pill, { type PillTone } from '../ui/Pill'
import { PlaybookShape } from '../ui/Shapes'
import { ago } from '../utils/clock'
import { fileLink } from '../utils/links'
import { howItRuns, STATUS } from '../utils/runWords'
import { when } from '../utils/when'
import { PlaybookName } from './Names'
import './PlaybookTable.css'

const GRADE: Record<string, PillTone> = { A: 'good', B: 'info', C: 'warning', F: 'bad' }
/** How many runs the bars go back. */
const SHOWN = 14
const REFRESH = 60_000

/** The newest runs of each playbook in a system. Null for people who don't see runs, and without a server that knows them. */
export function usePlaybookRuns(system: OpenSystem | undefined): PlaybookRuns[] | null {
  const sees = (useCompanyNow()?.membership.person.role ?? 'user') !== 'user'
  const id = system?.companyId
  return useServer(sees && id ? 'playbookRuns' : null, [{ system: id ?? '' }], REFRESH).value
}

/** Each run as a bar, the oldest first. */
function RunBars({ runs }: { runs: PlaybookRuns['runs'] }) {
  const shown = runs.slice(0, SHOWN).reverse()
  const how = (Object.keys(STATUS) as RunStatus[]).flatMap(status => {
    const n = shown.filter(r => r.status === status).length
    return n ? [{ status, words: `${n} ${STATUS[status].label.toLowerCase()}` }] : []
  })
  const title = shown.length === 1 ? 'Its only run' : `Last ${shown.length} runs`
  return (
    <HoverCard
      reach="none" title={title}
      trigger={<span className="run-bars" role="img" aria-label={`${title}: ${how.map(h => h.words).join(', ')}`}>{shown.map(r => <i key={r.id} className={`run-bar is-${r.status}`} />)}</span>}
    >
      {how.map(h => <span key={h.status} className="run-bars-key"><i className={`run-bar is-${h.status}`} />{h.words}</span>)}
    </HoverCard>
  )
}

interface PlaybookTableProps {
  system: OpenSystem
  playbooks: Playbook[]
  label: string
  runBy?: boolean
  /** Left out, the table says nothing about runs. */
  runs?: PlaybookRuns[] | null
}

export function PlaybookTable({ system, playbooks, label, runBy = false, runs }: PlaybookTableProps) {
  const navigate = useNavigate()
  const agentsOf = (p: Playbook) => system.contents.agents.filter(a => a.playbooks.includes(p.id)).map(a => a.name).join(', ')
  const runsOf = (p: Playbook) => runs?.find(r => r.playbook === p.id)?.runs ?? []
  const columns: Column<Playbook>[] = [
    {
      key: 'name', header: 'Playbook',
      cell: p => <span className="name-cell"><PlaybookShape runBy={p.kind === 'sop' ? 'person' : 'system'} /><PlaybookName system={system} playbook={p} className="name-link" />{p.stage !== 'live' && <Pill>{p.stage === 'draft' ? 'Draft' : 'Planned'}</Pill>}</span>,
    },
    ...runBy ? [{ key: 'by', header: 'Run by', cell: (p: Playbook) => agentsOf(p) || (p.kind === 'sop' ? 'People' : '—'), width: '16%' }] : [],
    { key: 'runs', header: 'Runs', cell: howItRuns, width: runs ? '14%' : '19%' },
    ...runs ? [
      { key: 'history', header: `Last ${SHOWN} runs`, width: 116, cell: (p: Playbook) => runsOf(p).length > 0 && <RunBars runs={runsOf(p)} /> },
      {
        key: 'last', header: 'Last run', width: 128, cell: (p: Playbook) => {
          const last = runsOf(p).at(0)
          if (!last) return p.kind === 'sop' ? '—' : 'Not yet'
          return <Link className="last-run" to={`/operations/runs/${last.id}`}><Pill tone={STATUS[last.status].tone}>{STATUS[last.status].label}</Pill><small>{ago(last.at)}</small></Link>
        },
      },
    ] : [],
    { key: 'updated', header: 'Updated', cell: p => p.updated ? when(`${p.updated.date}T12:00`) : '—', width: runs ? '12%' : '15%' },
    { key: 'grade', header: 'Grade', cell: p => p.grade ? <Pill tone={GRADE[p.grade]}>{p.grade}</Pill> : <Pill>Not graded</Pill>, width: 110 },
  ]
  return <DataTable label={label} columns={columns} rows={playbooks} rowKey={p => p.id} empty="No playbooks here yet." onOpen={p => void navigate(fileLink(system.id, p.path))} />
}

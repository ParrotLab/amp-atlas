import { useNavigate } from 'react-router-dom'
import type { Playbook } from '../../shared/system/readSystem'
import type { OpenSystem } from '../hooks/useEverySystem'
import DataTable, { type Column } from '../ui/DataTable'
import Pill, { type PillTone } from '../ui/Pill'
import { PlaybookShape } from '../ui/Shapes'
import { fileLink } from '../utils/links'
import { when } from '../utils/when'

const GRADE: Record<string, PillTone> = { A: 'good', B: 'info', C: 'warning', F: 'bad' }
const MODE = { autonomous: 'By itself', interactive: 'With a person' } as const

/** How a playbook runs, in a few words. */
export const howItRuns = (p: Playbook): string => p.kind === 'sop' ? 'A person follows it' : p.runMode ? MODE[p.runMode] : 'Not set'

export function PlaybookTable({ system, playbooks, label, runBy = false }: { system: OpenSystem; playbooks: Playbook[]; label: string; runBy?: boolean }) {
  const navigate = useNavigate()
  const agentsOf = (p: Playbook) => system.contents.agents.filter(a => a.playbooks.includes(p.id)).map(a => a.name).join(', ')
  const columns: Column<Playbook>[] = [
    {
      key: 'name', header: 'Playbook',
      cell: p => <span className="name-cell"><PlaybookShape runBy={p.kind === 'sop' ? 'person' : 'system'} />{p.name}{p.stage !== 'live' && <Pill>{p.stage === 'draft' ? 'Draft' : 'Planned'}</Pill>}</span>,
    },
    ...runBy ? [{ key: 'by', header: 'Run by', cell: (p: Playbook) => agentsOf(p) || (p.kind === 'sop' ? 'People' : '—'), width: '20%' }] : [],
    { key: 'runs', header: 'Runs', cell: howItRuns, width: '19%' },
    { key: 'updated', header: 'Updated', cell: p => p.updated ? when(`${p.updated.date}T12:00`) : '—', width: '15%' },
    { key: 'grade', header: 'Grade', cell: p => p.grade ? <Pill tone={GRADE[p.grade]}>{p.grade}</Pill> : <Pill>Not graded</Pill>, width: 110 },
  ]
  return <DataTable label={label} columns={columns} rows={playbooks} rowKey={p => p.id} empty="No playbooks here yet." onOpen={p => void navigate(fileLink(system.id, p.path))} />
}

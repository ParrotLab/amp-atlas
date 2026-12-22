import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Answer, ToolCallQuery } from '../../shared/api/calls'
import type { Page, ToolCall } from '../../shared/api/types'
import Button from '../components/Button'
import { useToast } from '../components/Toast'
import { usePlaces } from '../hooks/usePlaces'
import { usePages } from '../hooks/useServer'
import DataTable from '../ui/DataTable'
import Pill from '../ui/Pill'
import { MayBeOld, NoAnswerYet } from '../ui/ServerState'
import { AgentShape, PersonShape } from '../ui/Shapes'
import { asDay, clockDay } from '../utils/clock'
import { OUTCOME, toolName, whatHappened } from '../utils/runWords'
import { count } from '../utils/when'
import { toCsv } from './csv'
import Frame, { Pick, PickSystem } from './Frame'
import { PERIODS, sinceOf } from './Runs'

const EFFECTS: [string, string][] = [['not-read', 'Changes and sends'], ['send', 'Sent something'], ['change', 'Changed something'], ['delete', 'Deleted something'], ['pay', 'Paid something'], ['read', 'Only looked'], ['any', 'Everything']]

const approval = (c: ToolCall): string => c.approvedBy?.name ?? (c.outcome === 'stopped' ? 'None' : 'Not needed')
const reach = (c: ToolCall): string => c.peopleReached ? count(c.peopleReached, 'person', 'people') : ''

/** Everything agents changed or sent outside Atlas. */
export default function ActionLog() {
  const places = usePlaces()
  const { showToast } = useToast()
  const [period, setPeriod] = useState('6')
  const [system, setSystem] = useState('')
  const [tool, setTool] = useState('')
  const [effect, setEffect] = useState('not-read')
  const [exporting, setExporting] = useState(false)
  const [tools, setTools] = useState<string[]>([])

  const query: ToolCallQuery = {
    since: sinceOf(period), ...(system && { system }), ...(tool && { tool }), ...(effect !== 'any' && { effect: effect as ToolCallQuery['effect'] }),
  }
  const calls = usePages('toolCalls', query, 30_000)
  // Tools stay in the filter after choosing one, even though the list then only has that one.
  const seen = [...new Set([...tools, ...calls.value?.map(c => c.tool) ?? []])].sort()
  if (seen.length !== tools.length) setTools(seen)
  const who = (c: ToolCall) => c.by.kind === 'agent' ? places.agent(c.system, c.by.id).name || c.by.name || 'An agent' : c.by.name ?? 'Someone'

  const save = async () => {
    setExporting(true)
    const rows: ToolCall[] = []
    let next: string | null = null
    let error = ''
    do {
      const page: Answer<Page<ToolCall>> = await window.api.server.ask('toolCalls', { ...query, limit: 200, ...(next ? { cursor: next } : {}) })
      if (!page.ok) { error = page.error; break }
      rows.push(...page.value.items)
      next = page.value.next
    } while (next)
    setExporting(false)
    if (error) { showToast(`Couldn’t export it. ${error}`); return }
    const csv = toCsv([
      ['When', 'What happened', 'Tool', 'Agent or person', 'System', 'Approved by', 'People reached', 'Result', 'Problem'],
      ...rows.map(c => [c.at, whatHappened(c), toolName(c.tool), who(c), places.name(c.system), approval(c), String(c.peopleReached), OUTCOME[c.outcome].label, c.error ?? '']),
    ])
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    link.download = `action-log-${asDay(new Date())}.csv`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  }

  return (
    <Frame
      subtitle="Everything an agent changed or sent outside Atlas. It can’t be edited."
      actions={!!calls.value?.length && <Button disabled={exporting} onClick={() => void save()}>{exporting ? 'Exporting…' : 'Export'}</Button>}
    >
      {!calls.value ? <NoAnswerYet of={calls} /> : (
        <>
          <MayBeOld of={calls} />
          <div className="ops-filters">
            <Pick label="When" value={period} options={PERIODS} onChange={setPeriod} />
            <PickSystem places={places} value={system} onChange={setSystem} />
            <Pick label="Tool" all="All tools" value={tool} options={seen.map(t => [t, toolName(t)])} onChange={setTool} />
            <Pick label="What it did" value={effect} options={EFFECTS} onChange={setEffect} />
          </div>
          <div className="ops-table">
            <DataTable
              label="Actions" rows={calls.value} rowKey={c => c.id} empty="No actions like that in this period."
              columns={[
                { key: 'at', header: 'When', cell: c => <span className="no-wrap">{clockDay(c.at)}</span> },
                { key: 'what', header: 'What happened', cell: c => <>{c.run ? <Link className="job-name" to={`/operations/runs/${c.run}`} title="See the run">{whatHappened(c)}</Link> : <b>{whatHappened(c)}</b>}{c.error && <small>{c.error}</small>}</> },
                { key: 'tool', header: 'Tool', cell: c => toolName(c.tool) },
                { key: 'who', header: 'Agent', cell: c => <span className="name-cell">{c.by.kind === 'agent' ? <AgentShape state="idle" size={13} /> : <PersonShape name={who(c)} size={20} />}{who(c)}</span> },
                { key: 'approved', header: 'Approved by', cell: c => c.approvedBy ? <span className="name-cell"><PersonShape name={c.approvedBy.name} size={20} />{c.approvedBy.name}</span> : <span className="ops-quiet">{approval(c)}</span> },
                { key: 'reach', header: 'Reached', cell: c => <span className="no-wrap">{reach(c)}</span> },
                { key: 'result', header: 'Result', cell: c => <Pill tone={OUTCOME[c.outcome].tone}>{OUTCOME[c.outcome].label}</Pill> },
              ]}
            />
            {calls.more && <button type="button" className="show-more" onClick={calls.more}>Show more</button>}
          </div>
        </>
      )}
    </Frame>
  )
}

import { useState } from 'react'
import type { CostGroup, Costs } from '../../shared/api/types'
import { usePlaces } from '../hooks/usePlaces'
import { useServer } from '../hooks/useServer'
import Card, { Filters } from '../ui/Card'
import Facts from '../ui/Facts'
import Pill from '../ui/Pill'
import { MayBeOld, NoAnswerYet } from '../ui/ServerState'
import { asDay, daysAgo } from '../utils/clock'
import { inWords, modelName, money } from '../utils/runWords'
import { count } from '../utils/when'
import TimeSaved from './TimeSaved'
import Frame, { Pick, PickSystem, Stat } from './Frame'
import { PERIODS } from './Runs'

type By = 'playbook' | 'agent' | 'system' | 'model'
const BY: { value: By; label: string }[] = [{ value: 'playbook', label: 'Playbook' }, { value: 'agent', label: 'Agent' }, { value: 'system', label: 'System' }, { value: 'model', label: 'Model' }]
const FEW = 10
const tokens = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

/** One bar for each row, with its amount beside it. */
function Bars({ rows, nameOf }: { rows: Costs['rows']; nameOf: (row: Costs['rows'][number]) => string }) {
  const [all, setAll] = useState(false)
  const sorted = [...rows].sort((a, b) => b.costUsd - a.costUsd)
  const most = sorted[0]?.costUsd || 1
  if (!rows.length) return <p className="card-empty">No runs in this period.</p>
  return (
    <>
      <ul className="bars">
        {(all ? sorted : sorted.slice(0, FEW)).map(r => (
          <li key={r.key} title={`${nameOf(r)}: ${money(r.costUsd)} over ${count(r.runs, 'run')}, ${tokens.format(r.inputTokens)} tokens in and ${tokens.format(r.outputTokens)} out`}>
            <span className="name">{nameOf(r)}</span>
            <span className="track" aria-hidden="true"><span style={{ width: `${(r.costUsd / most) * 100}%` }} /></span>
            <b>{money(r.costUsd)}</b>
            <small>{count(r.runs, 'run')} · {tokens.format(r.inputTokens + r.outputTokens)} tokens</small>
          </li>
        ))}
      </ul>
      {sorted.length > FEW && <button type="button" className="quiet-link bars-all" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${sorted.length}`}</button>}
    </>
  )
}

/** What AI work costs, for admins. */
export default function CostPage() {
  const places = usePlaces()
  const [period, setPeriod] = useState('29')
  const [system, setSystem] = useState('')
  const [by, setBy] = useState<By>('playbook')
  const asking = (group: CostGroup) => ({ by: group, from: asDay(daysAgo(Number(period))), to: asDay(new Date()), ...(system && { system }) })
  const loaded = useServer('costs', [asking(by)], 60_000)
  const started = useServer('costs', [asking('started-by')], 60_000).value
  const costs = loaded.value

  const nameOf = (r: Costs['rows'][number]) => by === 'model' ? (r.key ? modelName(r.key) : r.name) : by === 'system' ? places.name(r.key || null) : r.name || r.key
  const startedName = (r: Costs['rows'][number]) => r.key.startsWith('system:') ? inWords(r.key.slice(7) || 'atlas') : r.name
  // Every run has exactly one starter, so these are the runs without counting any twice.
  const runs = started?.rows.reduce((sum, r) => sum + r.runs, 0) ?? 0
  const withCost = costs ? runs - costs.runsWithoutCost : 0
  const limit = costs?.monthlyLimitUsd ?? null

  return (
    <Frame subtitle="What AI work costs, and who or what started it." actions={<Pill>Admins only</Pill>}>
      <div className="ops-filters">
        <Pick label="When" value={period} options={PERIODS} onChange={setPeriod} />
        <PickSystem places={places} value={system} onChange={setSystem} />
      </div>
      {!costs ? <NoAnswerYet of={loaded} /> : (
        <>
          <MayBeOld of={loaded} />
          <div className="stats">
            <Stat name="Spent in this period" value={money(costs.totalUsd)} note={!!runs && `over ${count(runs, 'run')}`} />
            <Stat name="Average per run" value={withCost > 0 ? money(costs.totalUsd / withCost) : '–'} />
            <Stat name="Spent this month" value={money(costs.monthToDateUsd)} note={limit === null ? 'whole company, no limit set' : `of ${money(limit)}, whole company`} />
            <Stat name="Runs with no cost reported" value={costs.runsWithoutCost} note={costs.runsWithoutCost > 0 && 'not in the totals'} />
          </div>
          <TimeSaved from={asDay(daysAgo(Number(period)))} to={asDay(new Date())} system={system} />
          <div className="page-columns">
            <Card title="Cost by" action={<Filters label="Cost by" value={by} options={BY} onChange={setBy} />}>
              <Bars key={by} rows={costs.rows} nameOf={nameOf} />
              {by === 'playbook' && <p className="ops-note bars-note">When a run uses several playbooks, its cost is split evenly between them.</p>}
            </Card>
            <div className="page-column">
              <Card title="Started by">
                {started?.rows.length === 0 && <p className="card-empty">No runs in this period.</p>}
                {started && started.rows.length > 0 && <Facts items={[...started.rows].sort((a, b) => b.runs - a.runs).slice(0, FEW).map(r => [startedName(r), `${count(r.runs, 'run')} · ${money(r.costUsd)}`])} />}
              </Card>
              <Card title="Limits">
                <Facts items={[['Company, a month', limit === null ? 'None' : money(limit)], ['Left this month', limit !== null && money(Math.max(0, limit - costs.monthToDateUsd))]]} />
                <p className="ops-note bars-note">{limit === null ? 'A limit in the company’s settings stops new runs once it’s reached.' : 'New runs stop once the month’s limit is reached. Each run also has a budget of its own.'}</p>
              </Card>
            </div>
          </div>
        </>
      )}
    </Frame>
  )
}

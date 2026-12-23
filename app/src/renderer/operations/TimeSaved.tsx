import { Link } from 'react-router-dom'
import { useServer } from '../hooks/useServer'
import Card from '../ui/Card'
import DataTable from '../ui/DataTable'
import { money } from '../utils/runWords'
import { count } from '../utils/when'

const hoursOf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const Unset = () => <span className="ops-quiet">Not set</span>

/** The human work that jobs did instead, next to what they cost. */
export default function TimeSaved({ from, to, system }: { from: string; to: string; system: string }) {
  const saved = useServer('savings', [{ from, to, ...(system && { system }) }], 60_000).value
  // A server that's older than the app doesn't know this yet.
  if (!saved) return null
  return (
    <Card title="Time saved by jobs">
      <p className="ops-note bars-note">
        {saved.runs === 0 ? 'No job finished a run in this period.' : <><b>{hoursOf.format(saved.hours)} hours</b> of human work over {count(saved.runs, 'finished run')}. A person doing it would have cost <b>{money(saved.humanUsd)}</b>. The AI cost <b>{money(saved.aiUsd)}</b>.</>}
        {saved.runsWithoutEstimate > 0 && ` ${count(saved.runsWithoutEstimate, 'run')} can’t be counted in full yet, because the job doesn’t say what it saves.`}
      </p>
      {saved.rows.length > 0 && (
        <div className="ops-table time-saved">
          <DataTable
            label="Time saved by jobs" rows={saved.rows} rowKey={r => `${r.system} ${r.job}`} empty=""
            columns={[
              { key: 'job', header: 'Job', cell: r => <Link className="job-name" to={`/operations?system=${encodeURIComponent(r.system)}&job=${encodeURIComponent(r.job)}`} title="See its runs">{r.name}</Link> },
              { key: 'runs', header: 'Finished runs', cell: r => r.runs },
              { key: 'each', header: 'A run saves', cell: r => r.minutesPerRun === null ? <Unset /> : <span className="no-wrap">{r.minutesPerRun} min</span> },
              { key: 'hours', header: 'Hours saved', cell: r => r.hours === null ? '–' : hoursOf.format(r.hours) },
              { key: 'human', header: 'Human cost', cell: r => r.humanUsd === null ? '–' : <>{money(r.humanUsd)}<small className="no-wrap">at {money(r.hourlyUsd!)} an hour</small></> },
              { key: 'ai', header: 'AI cost', cell: r => money(r.aiUsd) },
            ]}
          />
        </div>
      )}
    </Card>
  )
}

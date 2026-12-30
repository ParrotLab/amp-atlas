import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useEverySystem } from '../hooks/useEverySystem'
import { useMetrics } from '../hooks/useMetrics'
import { MetricCards, MetricsTab } from '../system/Metrics'
import { SystemShape } from '../ui/Shapes'
import { systemLink } from '../utils/links'

/** Each system's own numbers under the company's, with where they come from. */
export default function SystemNumbers() {
  const whole = useEverySystem()
  const metrics = useMetrics(whole?.systems ?? [])
  const [open, setOpen] = useState<string | null>(null)
  if (!whole) return null
  const read = whole.systems.map(system => ({ system, found: metrics.read(system, null), problem: metrics.problem(system) }))
  const without = read.filter(r => !r.found).map(r => r.system.name)
  return (
    <section className="score-systems" aria-label="Numbers from each system">
      <h2>Numbers from each system</h2>
      <p>Each system sends these to Atlas. They’re read again every hour.</p>
      {read.map(({ system, found, problem }) => found && (
        <section key={system.id} aria-label={system.name}>
          <div className="score-system">
            <SystemShape color={system.color} icon={system.icon} size={26} />
            <h3><Link to={systemLink(system.id)}>{system.name}</Link></h3>
            <button type="button" className="quiet-link" aria-expanded={open === system.id} aria-label={`${open === system.id ? 'Hide' : 'Show'} the history of ${system.name}`} onClick={() => setOpen(open === system.id ? null : system.id)}>{open === system.id ? 'Hide history' : 'Show history'}</button>
          </div>
          {open === system.id ? <MetricsTab metrics={found.metrics} problem={problem} /> : <MetricCards metrics={found.metrics} sources />}
        </section>
      ))}
      {without.length > 0 && <p>{without.join(', ')} {without.length === 1 ? 'doesn’t' : 'don’t'} send Atlas any numbers yet.</p>}
    </section>
  )
}

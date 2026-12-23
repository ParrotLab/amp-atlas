import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { checkSystem, type OtherSystem } from '../../shared/system/checkSystem'
import type { OpenSystem } from '../hooks/useEverySystem'
import Card from '../ui/Card'
import Pill from '../ui/Pill'
import { fileLink } from '../utils/links'
import { count } from '../utils/when'

const MOST = 40

/** What's missing, doubled or broken in a system's files, with a link to where each one is fixed. */
export default function HealthCard({ system, files, others }: { system: OpenSystem; files: string[]; others: OtherSystem[] }) {
  const checks = useMemo(() => checkSystem(system.contents, files, others), [system.contents, files, others])
  const total = checks.reduce((n, c) => n + c.problems.length, 0)
  return (
    <Card title="Health check" action={<small>{total ? `${count(total, 'thing')} to fix` : 'Everything is in order'}</small>}>
      <div className="health">
        {checks.map(c => c.problems.length === 0
          ? <p key={c.about} className="health-fine"><span>{c.about}</span><Pill tone="good">Yes</Pill></p>
          : (
            <details key={c.about}>
              <summary><span>{c.about}</span><Pill tone="warning">{c.problems.length} to fix</Pill></summary>
              <ul>
                {c.problems.slice(0, MOST).map(p => (
                  <li key={`${p.file} ${p.message}`}>{p.message}{p.file && <Link className="quiet-link" to={fileLink(system.id, p.file)} aria-label={`Open ${p.file}`}>Open</Link>}</li>
                ))}
                {c.problems.length > MOST && <li>And {c.problems.length - MOST} more.</li>}
              </ul>
            </details>
          ))}
      </div>
    </Card>
  )
}

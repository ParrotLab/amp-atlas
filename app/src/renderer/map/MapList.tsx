import { Link } from 'react-router-dom'
import type { OpenSystem } from '../hooks/useEverySystem'
import { SubSystemRing } from '../system/Metrics'
import { AgentShape, PlaybookShape, SubSystemShape, SystemShape } from '../ui/Shapes'
import { agentLink, fileLink, mapLink, subSystemLink } from '../utils/links'
import { groupsOf } from './layout'

/** The same map as a list, for anyone who'd rather read it or uses a screen reader. */
export default function MapList({ systems }: { systems: OpenSystem[] }) {
  return (
    <div className="map-list">
      {systems.map(s => (
        <section key={s.id} className="card" aria-label={s.name}>
          <h2><SystemShape color={s.color} size={18} /><Link to={mapLink(s.id)}>{s.name}</Link></h2>
          {groupsOf(s.contents).map(g => (
            <details key={g.id ?? ''} open={systems.length === 1}>
              <summary>{g.id ? <SubSystemRing system={s} id={g.id} size={16} /> : <SubSystemShape progress={0} health="none" size={16} />}{g.name}<small>{g.branches.reduce((n, b) => n + b.playbooks.length, 0)}</small></summary>
              {g.id && <Link className="quiet-link" to={subSystemLink(s.id, g.id)}>Open {g.name}</Link>}
              <ul>
                {g.branches.map(b => {
                  const playbooks = b.playbooks.map(p => <li key={p.id}><PlaybookShape runBy={p.kind === 'sop' ? 'person' : 'system'} /><Link to={fileLink(s.id, p.path)}>{p.name}</Link></li>)
                  return b.agent
                    ? <li key={b.agent.id} className="map-list-agent"><AgentShape state="idle" size={16} /><Link to={agentLink(s.id, b.agent.id)}>{b.agent.name}</Link><ul>{playbooks}</ul></li>
                    : playbooks
                })}
              </ul>
            </details>
          ))}
        </section>
      ))}
    </div>
  )
}

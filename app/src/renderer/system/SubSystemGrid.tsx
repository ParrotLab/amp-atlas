import { Link } from 'react-router-dom'
import type { OpenSystem } from '../hooks/useEverySystem'
import { SubSystemShape } from '../ui/Shapes'
import { subSystemLink } from '../utils/links'
import { count } from '../utils/when'
import { subSystemName } from '../utils/workItems'

/** Sub-systems side by side, each one opening its page. */
export default function SubSystemGrid({ owned, place = true }: { owned: { system: OpenSystem; id: string }[]; place?: boolean }) {
  return (
    <div className="owns">
      {owned.map(o => (
        <Link className="row" key={`${o.system.id} ${o.id}`} to={subSystemLink(o.system.id, o.id)}>
          <SubSystemShape progress={0} health="none" size={34} />
          <span className="row-text"><b>{subSystemName(o.system, o.id)}</b><small>{place && `${o.system.name} · `}{count(o.system.contents.playbooks.filter(p => p.subSystem === o.id).length, 'playbook')}</small></span>
        </Link>
      ))}
    </div>
  )
}

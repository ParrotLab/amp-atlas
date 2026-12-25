import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import type { Places } from '../hooks/usePlaces'
import { AgentName, PlaybookName } from '../system/Names'

interface InSystem { places: Places; system: string | null }

/** Such as “Kitchen › Baking”, where each part opens its page. A system that isn't on this computer is only a name. */
export function PlaceLinks({ places, system, subSystem = null }: InSystem & { subSystem?: string | null }) {
  return (
    <span className="place-links">
      {places.parts(system, subSystem).map((p, i) => (
        <Fragment key={p.name}>{i > 0 && ' › '}{p.link ? <Link to={p.link}>{p.name}</Link> : p.name}</Fragment>
      ))}
    </span>
  )
}

export function AgentLink({ places, system, id, className }: InSystem & { id: string | null; className?: string }) {
  const at = places.open(system)
  const agent = at?.contents.agents.find(a => a.id === id)
  return <span className={className ? undefined : 'place-links'}>{at && agent ? <AgentName system={at} agent={agent} className={className} /> : places.agent(system, id).name}</span>
}

/** A playbook by its name, or by the one it had when it ran. */
export function PlaybookLink({ places, system, id, name, className }: InSystem & { id: string; name?: string; className?: string }) {
  const at = places.open(system)
  const playbook = at?.contents.playbooks.find(p => p.id === id)
  return at && playbook ? <PlaybookName system={at} playbook={playbook} name={name} className={className} /> : <>{name ?? id}</>
}

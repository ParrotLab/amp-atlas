import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import type { Places } from '../hooks/usePlaces'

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

export function AgentLink({ places, system, id }: InSystem & { id: string | null }) {
  const { name, link } = places.agent(system, id)
  return <span className="place-links">{link ? <Link to={link}>{name}</Link> : name}</span>
}

export function PlaybookLinks({ places, system, ids }: InSystem & { ids: string[] }) {
  return (
    <span className="place-links">
      {ids.map((id, i) => {
        const { name, link } = places.playbook(system, id)
        return <Fragment key={id}>{i > 0 && ', '}{link ? <Link to={link}>{name}</Link> : name}</Fragment>
      })}
    </span>
  )
}

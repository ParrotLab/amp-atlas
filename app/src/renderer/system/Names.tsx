import { Link } from 'react-router-dom'
import type { Agent, Playbook } from '../../shared/system/readSystem'
import type { OpenSystem, WholeCompany } from '../hooks/useEverySystem'
import HoverCard from '../ui/HoverCard'
import Pill from '../ui/Pill'
import { AgentShape, PersonShape, PlaybookShape } from '../ui/Shapes'
import { agentSubSystem } from '../utils/describeFile'
import { agentLink, fileLink, personLink } from '../utils/links'
import { howItRuns } from '../utils/runWords'
import { count } from '../utils/when'
import { ROLE, runsWhat, subSystemName } from '../utils/workItems'

const place = (system: OpenSystem, subSystem: string | null): string => [system.name, subSystemName(system, subSystem)].filter(Boolean).join(' › ')

/** An agent's name, linked to its page. Pointing at it says what it does. */
export function AgentName({ system, agent, className }: { system: OpenSystem; agent: Agent; className?: string }) {
  return (
    <HoverCard reach="link" title={agent.name} shape={<AgentShape state="idle" size={18} />} trigger={<Link className={className} to={agentLink(system.id, agent.id)}>{agent.name}</Link>}>
      {agent.description && <span className="at-hover-about">{agent.description}</span>}
      <span>{place(system, agentSubSystem(agent, system.contents))} · {count(agent.playbooks.length, 'playbook')}</span>
    </HoverCard>
  )
}

/** A playbook's name, linked to its file. Pointing at it says what it does and who runs it. */
export function PlaybookName({ system, playbook, name = playbook.name, className }: { system: OpenSystem; playbook: Playbook; name?: string; className?: string }) {
  const agents = system.contents.agents.filter(a => a.playbooks.includes(playbook.id)).map(a => a.name)
  return (
    <HoverCard
      reach="link" title={name} shape={<PlaybookShape runBy={playbook.kind === 'sop' ? 'person' : 'system'} size={12} />}
      trigger={<Link className={className} to={fileLink(system.id, playbook.path)}>{name}</Link>}
    >
      {playbook.description && <span className="at-hover-about">{playbook.description}</span>}
      <span>{place(system, playbook.subSystem)}</span>
      <span>{howItRuns(playbook)}{agents.length > 0 && ` · run by ${agents.join(', ')}`}</span>
    </HoverCard>
  )
}

/** A person's name, linked to their page when they're in the company's people list. */
export function PersonName({ whole, who }: { whole: WholeCompany; who: string }) {
  const person = whole.people.find(p => p.login.toLowerCase() === who.toLowerCase())
  if (!person) return <>{who}</>
  const runs = runsWhat(whole, person)
  const systems = person.systems.flatMap(id => whole.systems.find(s => s.companyId === id)?.name ?? [])
  return (
    <HoverCard reach="link" title={person.name} shape={<PersonShape name={person.name} size={24} />} aside={<Pill>{ROLE[person.role]}</Pill>} trigger={<Link className="name-link" to={personLink(person.login)}>{person.name}</Link>}>
      {runs && <span>Runs {runs}</span>}
      {systems.length > 0 && <span>Works in {systems.join(', ')}</span>}
    </HoverCard>
  )
}

/** Such as “Riley Ash runs it”, for the top of a page. */
export function RunsIt({ whole, who, does = 'runs it' }: { whole: WholeCompany; who: string; does?: string }) {
  const name = whole.people.find(p => p.login.toLowerCase() === who.toLowerCase())?.name ?? who
  return <span className="people-line"><span><PersonShape name={name} size={22} /><span><PersonName whole={whole} who={who} /> {does}</span></span></span>
}

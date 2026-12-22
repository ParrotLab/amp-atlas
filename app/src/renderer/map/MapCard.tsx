import { useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import { CloseIcon } from '../components/SystemIcons'
import type { CompanyPerson } from '../../shared/company/about'
import { managerOf, nameOf, type OpenSystem } from '../hooks/useEverySystem'
import { MetricLines } from '../system/Metrics'
import { howItRuns } from '../system/PlaybookTable'
import { PersonShape } from '../ui/Shapes'
import { agentLink, fileLink, mapLink, subSystemLink } from '../utils/links'
import { count } from '../utils/when'
import { subSystemName } from '../utils/workItems'
import type { MapNode } from './layout'

const KIND = { company: 'Company', system: 'System', 'sub-system': 'Sub-system', agent: 'Agent', playbook: 'Playbook', sop: 'SOP' } as const

/** Where a node's own page is. */
export function pageOf(node: MapNode, system: OpenSystem | undefined): string | null {
  if (!system) return null
  const { playbooks } = system.contents
  if (node.kind === 'system') return mapLink(system.id)
  if (node.kind === 'sub-system') return node.id ? subSystemLink(system.id, node.id) : null
  if (node.kind === 'agent') return agentLink(system.id, node.id)
  const playbook = playbooks.find(p => p.id === node.id)
  return playbook ? fileLink(system.id, playbook.path) : null
}

/** What was chosen on the map, with a way to open it. */
export default function MapCard({ node, system, people, onClose, focused = false }: {
  node: MapNode; system: OpenSystem; people: CompanyPerson[]; onClose: () => void
  /** Already looking at this system alone. */
  focused?: boolean
}) {
  const navigate = useNavigate()
  const { subSystems, playbooks, agents } = system.contents
  const playbook = playbooks.find(p => p.id === node.id)
  const agent = agents.find(a => a.id === node.id)
  const inSub = node.kind === 'sub-system' ? playbooks.filter(p => p.subSystem === (node.id || null)) : []
  const about = node.kind === 'system' ? system.about?.summary : node.kind === 'agent' ? agent?.description : playbook?.description
  const manager = node.kind === 'system' ? managerOf(system) : node.kind === 'sub-system' ? managerOf(system, node.id) : null
  const facts = node.kind === 'system' ? [count(subSystems.length, 'sub-system'), count(agents.length, 'agent'), count(playbooks.length, 'playbook')]
    : node.kind === 'sub-system' ? [system.name, count(inSub.filter(p => p.kind === 'playbook').length, 'playbook'), count(inSub.filter(p => p.kind === 'sop').length, 'SOP')]
    : node.kind === 'agent' ? [system.name, count(agent?.playbooks.length ?? 0, 'playbook')]
    : [[system.name, subSystemName(system, playbook?.subSystem ?? null)].filter(Boolean).join(' › '), playbook ? howItRuns(playbook) : '']
  const page = pageOf(node, system)
  const go = (to: string) => void navigate(to)

  return (
    <aside className="map-card" aria-label={node.name}>
      <button type="button" className="map-card-close" aria-label="Close" onClick={onClose}><CloseIcon size={16} /></button>
      <small>{KIND[node.kind]}</small>
      <h2>{node.name}</h2>
      <p className="map-card-facts">{facts.filter(Boolean).join(' · ')}</p>
      {about && <p className="map-card-about">{about}</p>}
      {(node.kind === 'system' || (node.kind === 'sub-system' && node.id)) && <MetricLines system={system} id={node.kind === 'system' ? null : node.id} />}
      {manager && <p className="people-line"><span><PersonShape name={nameOf(people, manager)} size={22} />{nameOf(people, manager)} runs it</span></p>}
      <div className="map-card-actions">
        {node.kind === 'system' ? (
          <>
            {!focused && <Button variant="primary" onClick={() => go(mapLink(system.id))}>Focus on {system.name}</Button>}
            <Button onClick={() => go(`/system/${system.id}`)}>Open files</Button>
          </>
        ) : page && <Button variant="primary" onClick={() => go(page)}>Open {KIND[node.kind].replace(/^[A-Z](?=[a-z])/, l => l.toLowerCase())}</Button>}
      </div>
    </aside>
  )
}

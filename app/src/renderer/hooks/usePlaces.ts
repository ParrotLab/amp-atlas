import { useMemo } from 'react'
import { agentLink, fileLink } from '../utils/links'
import { subSystemName } from '../utils/workItems'
import { useCompanyNow } from './useCompany'
import { useEverySystem, type OpenSystem } from './useEverySystem'

export interface Places {
  /** Every system this person has, for a filter. */
  systems: { id: string; name: string }[]
  /** The copy on this computer, when there is one. */
  open: (system: string | null) => OpenSystem | null
  /** Such as “Kitchen › Baking”. */
  name: (system: string | null, subSystem?: string | null) => string
  color: (system: string | null) => string
  agent: (system: string | null, id: string | null) => { name: string; link: string | null }
  playbook: (system: string | null, id: string) => { name: string; link: string | null }
}

/** The server calls systems, agents and playbooks by their ids. This knows their names and pages. */
export function usePlaces(): Places {
  const whole = useEverySystem()
  const membership = useCompanyNow()?.membership
  return useMemo(() => {
    const mine = membership?.systems ?? []
    const open = (system: string | null) => (system && whole?.systems.find(s => s.companyId === system)) || null
    return {
      systems: mine.map(({ id, name }) => ({ id, name })),
      open,
      name: (system, subSystem) => {
        if (!system) return 'Company'
        const name = mine.find(s => s.id === system)?.name ?? open(system)?.name ?? system
        const sub = open(system) && subSystemName(open(system)!, subSystem ?? null)
        return sub ? `${name} › ${sub}` : name
      },
      color: system => mine.find(s => s.id === system)?.color ?? '#7A6F86',
      agent: (system, id) => {
        const at = open(system)
        const found = at?.contents.agents.find(a => a.id === id)
        return { name: found?.name ?? (id === 'playbook-runner' ? 'Playbook runner' : id ?? ''), link: at && found ? agentLink(at.id, found.id) : null }
      },
      playbook: (system, id) => {
        const at = open(system)
        const found = at?.contents.playbooks.find(p => p.id === id)
        return { name: found?.name ?? id, link: at && found ? fileLink(at.id, found.path) : null }
      },
    }
  }, [whole, membership])
}

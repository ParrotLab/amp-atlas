import type { Agent, Playbook, System } from '../../shared/system/readSystem'
import { agentSubSystem } from './describeFile'
import { count } from './when'

export interface RunGroup {
  key: string
  name: string
  note: string
  agent?: Agent
  playbooks: Playbook[]
}

/**
 * Who runs what in a sub-system: each agent with its playbooks, then the ones people start with
 * Claude, then the SOPs people follow. A playbook two agents run is under both.
 */
export function howRun(system: System, subSystem: string): RunGroup[] {
  const here = system.playbooks.filter(p => p.subSystem === subSystem)
  const agents = system.agents.flatMap((agent): RunGroup[] => {
    const playbooks = here.filter(p => agent.playbooks.includes(p.id))
    if (!playbooks.length && agentSubSystem(agent, system) !== subSystem) return []
    const elsewhere = agent.playbooks.length - playbooks.length
    const mode = agent.runMode === 'autonomous' ? 'Runs by itself' : agent.runMode === 'interactive' ? 'Works with a person' : 'Agent'
    return [{ key: agent.id, name: agent.name, agent, playbooks, note: elsewhere > 0 ? `${mode} · ${count(elsewhere, 'more playbook')} elsewhere` : mode }]
  })
  const alone = here.filter(p => !system.agents.some(a => a.playbooks.includes(p.id)))
  const withClaude = alone.filter(p => p.kind === 'playbook')
  const sops = alone.filter(p => p.kind === 'sop')
  return [
    ...agents,
    ...withClaude.length ? [{ key: 'claude', name: 'No agent yet', note: 'A person starts these with Claude', playbooks: withClaude }] : [],
    ...sops.length ? [{ key: 'people', name: 'Run by people', note: 'SOPs a person follows', playbooks: sops }] : [],
  ]
}

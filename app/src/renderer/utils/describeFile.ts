import type { Agent, Playbook, SubSystem, System } from '../../shared/system/readSystem'
import { friendlyFileName } from './naming'

export interface FileDescription {
  /** What it is, such as “Playbook”. */
  type: string
  /** Its name for people. */
  title: string
  /** Renaming a playbook or an agent means renaming what others refer to, so it's done in the file list. */
  canRename: boolean
  playbook?: Playbook
  agent?: Agent
  /** Agents that run this playbook. */
  runBy: Agent[]
  subSystem: SubSystem | null
}

const PLAYBOOK = /^\.claude\/skills\/([^/]+)\/SKILL\.md$/
const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** The sub-system an agent belongs to: the one it's named after, or the only one it works for. */
export function agentSubSystem(agent: Agent, system: System): string | null {
  const named = system.subSystems.find(s => agent.id === s.id || agent.id === `${s.id}-agent`)
  if (named) return named.id
  const worksFor = new Set(system.playbooks.filter(p => agent.playbooks.includes(p.id)).map(p => p.subSystem))
  return worksFor.size === 1 ? [...worksFor][0] : null
}

/** What a file is, from where it sits and what the system says about it. */
export function describeFile(path: string, system: System | undefined): FileDescription {
  const name = path.split('/').pop() ?? ''
  const plain = { title: friendlyFileName(name), canRename: true, runBy: [], subSystem: null }
  const subSystem = (id: string | null | undefined) => system?.subSystems.find(s => s.id === id) ?? null

  const id = PLAYBOOK.exec(path)?.[1]
  if (id) {
    const playbook = system?.playbooks.find(p => p.id === id)
    return {
      type: id.endsWith('-sop') ? 'SOP' : 'Playbook',
      title: playbook?.name ?? friendlyFileName(id),
      canRename: false,
      playbook,
      runBy: system?.agents.filter(a => a.playbooks.includes(id)) ?? [],
      subSystem: subSystem(playbook?.subSystem),
    }
  }
  const agent = system?.agents.find(a => a.path === path)
  if (agent) return { ...plain, type: 'Agent', title: agent.name, canRename: false, agent, subSystem: subSystem(agentSubSystem(agent, system!)) }

  const [top, second] = path.split('/')
  if (top === 'readmes') return { ...plain, type: 'Readme', subSystem: system?.subSystems.find(s => s.readme === path) ?? null }
  if (top === 'reference' || top === 'work') {
    return { ...plain, type: top === 'work' ? 'Work' : 'Reference', subSystem: system?.subSystems.find(s => second && same(s.id, second)) ?? null }
  }
  if (path === name && /\.md$/i.test(name)) return { ...plain, type: /^readme\.md$/i.test(name) ? 'Readme' : 'Instructions' }
  return { ...plain, type: 'File' }
}

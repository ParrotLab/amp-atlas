import type { Agent, Playbook, System } from '../../shared/system/readSystem'
import { agentSubSystem } from '../utils/describeFile'

export type NodeKind = 'company' | 'system' | 'sub-system' | 'agent' | 'playbook' | 'sop'

/** One thing on a map, with its place. The middle of the map is 0, 0. */
export interface MapNode {
  key: string
  kind: NodeKind
  name: string
  x: number
  y: number
  /** The node it's part of, or that runs it. */
  parent: string | null
  /** Its system's id in Atlas. Empty for the company. */
  systemId: string
  /** Its own id inside the system. */
  id: string
  /** Which side of the middle it's on, so labels can point away from it. */
  side: 'left' | 'right'
}

export interface MapSystem { id: string; name: string; contents: System }
export interface Bounds { left: number; top: number; right: number; bottom: number }

/** One agent with its playbooks, or the playbooks no agent runs. */
interface Branch { agent: Agent | null; playbooks: Playbook[] }
interface Group { id: string | null; name: string; branches: Branch[] }

const kindOf = (p: Playbook): NodeKind => p.kind === 'sop' ? 'sop' : 'playbook'

/** What hangs off each sub-system. Every playbook and agent is there exactly once. */
export function groupsOf(system: System): Group[] {
  const ids: (string | null)[] = [...system.subSystems.map(s => s.id), null]
  return ids.flatMap((id): Group[] => {
    const known = (sub: string | null) => system.subSystems.some(s => s.id === sub) ? sub : null
    const here = system.playbooks.filter(p => known(p.subSystem) === id)
    const placed = new Set<string>()
    const agents = system.agents.filter(a => known(agentSubSystem(a, system)) === id)
    const branches = agents.map((agent): Branch => {
      const playbooks = here.filter(p => agent.playbooks.includes(p.id) && !placed.has(p.id))
      playbooks.forEach(p => placed.add(p.id))
      return { agent, playbooks }
    })
    const alone = here.filter(p => !placed.has(p.id))
    if (alone.length) branches.push({ agent: null, playbooks: alone })
    if (id === null && !branches.length) return []
    return [{ id, name: system.subSystems.find(s => s.id === id)?.name ?? 'Shared', branches }]
  })
}

const SPACING = 13
const NARROWEST = 8
const AGENT_WIDTH = 74

/** How far out each ring is, as a part of the outermost one. */
const RINGS = { system: 0.27, 'sub-system': 0.56, agent: 0.78, playbook: 1 } as const

export interface CompanyLayout { nodes: MapNode[]; rings: Record<keyof typeof RINGS, number> }

/**
 * The whole company as rings around its middle. Each system gets a slice as wide as what's in it,
 * so nothing overlaps however many playbooks there are.
 */
export function layOutCompany(company: string, systems: MapSystem[]): CompanyLayout {
  const slices = systems.map(system => {
    const groups = groupsOf(system.contents).map(group => {
      const leaves = group.branches.reduce((n, b) => n + b.playbooks.length, 0)
      const agents = group.branches.filter(b => b.agent).length
      return { group, width: Math.max(leaves, NARROWEST, (agents * AGENT_WIDTH) / (SPACING * RINGS.agent)) + 1.5 }
    })
    return { system, groups, width: Math.max(NARROWEST * 2, groups.reduce((n, g) => n + g.width, 0)) + 3 }
  })
  const total = slices.reduce((n, s) => n + s.width, 0)
  const outer = Math.max(400, (total * SPACING) / (2 * Math.PI))
  const rings = Object.fromEntries(Object.entries(RINGS).map(([ring, part]) => [ring, part * outer])) as CompanyLayout['rings']

  const nodes: MapNode[] = [{ key: 'company', kind: 'company', name: company, x: 0, y: 0, parent: null, systemId: '', id: '', side: 'right' }]
  const add = (ring: keyof typeof RINGS, at: number, node: Omit<MapNode, 'x' | 'y' | 'side'>) => {
    // The first system starts at the top, and they go round like a clock.
    const angle = (at / total) * 2 * Math.PI - Math.PI / 2
    const x = Math.cos(angle) * rings[ring]
    nodes.push({ ...node, x, y: Math.sin(angle) * rings[ring], side: x < -1 ? 'left' : 'right' })
  }

  let start = 0
  for (const { system, groups, width } of slices) {
    const systemKey = `s ${system.id}`
    add('system', start + width / 2, { key: systemKey, kind: 'system', name: system.name, parent: 'company', systemId: system.id, id: system.id })
    let at = start + 1.5
    for (const { group, width: groupWidth } of groups) {
      const groupKey = group.id === null ? systemKey : `u ${system.id} ${group.id}`
      if (group.id !== null) add('sub-system', at + groupWidth / 2, { key: groupKey, kind: 'sub-system', name: group.name, parent: systemKey, systemId: system.id, id: group.id })
      const leaves = group.branches.reduce((n, b) => n + b.playbooks.length, 0)
      const agents = group.branches.filter(b => b.agent).length
      let leaf = at + (groupWidth - leaves) / 2 + 0.5
      let nth = 0
      for (const { agent, playbooks } of group.branches) {
        const agentKey = agent && `a ${system.id} ${agent.id}`
        // Agents are spread evenly over their sub-system, so their names never touch.
        if (agent) add('agent', at + (groupWidth * (nth++ + 0.5)) / agents, { key: agentKey!, kind: 'agent', name: agent.name, parent: groupKey, systemId: system.id, id: agent.id })
        for (const p of playbooks) add('playbook', leaf++, { key: `p ${system.id} ${p.id}`, kind: kindOf(p), name: p.name, parent: agentKey ?? groupKey, systemId: system.id, id: p.id })
      }
      at += groupWidth
    }
    start += width
  }
  return { nodes, rings }
}

const ROW = 25
const COLUMNS = { 'sub-system': 260, agent: 450, playbook: 540 } as const
const SMALLEST = 3 * ROW

export interface FocusOptions {
  show: { agents: boolean; playbooks: boolean; sops: boolean }
  /** Sub-systems shown without what's in them. */
  closed: string[]
  /** Show only this sub-system, with everything beside it. */
  only?: string
  /** How much room a sub-system needs for what's drawn in it. */
  tall?: (id: string) => number
}

/** One system as a tree: its sub-systems on both sides, then agents, then playbooks by name. */
export function layOutSystem(system: MapSystem, { show, closed, only, tall = () => 0 }: FocusOptions): MapNode[] {
  const systemKey = `s ${system.id}`
  const visible = (p: Playbook) => p.kind === 'sop' ? show.sops : show.playbooks
  const blocks = groupsOf(system.contents).filter(g => !only || g.id === only).map(group => {
    const branches = group.id !== null && closed.includes(group.id) ? [] : group.branches.map(b => ({ agent: show.agents ? b.agent : null, playbooks: b.playbooks.filter(visible) }))
      .filter(b => b.agent || b.playbooks.length)
      .map(b => ({ ...b, height: Math.max(b.playbooks.length, b.agent ? 2.4 : 0) * ROW + 8 }))
    return { group, branches, height: Math.max(SMALLEST, tall(group.id ?? ''), branches.reduce((n, b) => n + b.height, 0)) + 26 }
  })

  // Fill the right side until it holds half, so both sides end up about as tall.
  const half = blocks.reduce((n, b) => n + b.height, 0) / 2
  const sides: Record<'right' | 'left', typeof blocks> = { right: [], left: [] }
  let used = 0
  for (const block of blocks) {
    sides[only || used + block.height / 2 <= half || !sides.right.length ? 'right' : 'left'].push(block)
    used += block.height
  }

  const nodes: MapNode[] = only ? [] : [{ key: systemKey, kind: 'system', name: system.name, x: 0, y: 0, parent: null, systemId: system.id, id: system.id, side: 'right' }]
  for (const side of ['right', 'left'] as const) {
    const way = side === 'right' ? 1 : -1
    let top = -sides[side].reduce((n, b) => n + b.height, 0) / 2
    for (const { group, branches, height } of sides[side]) {
      const middle = top + height / 2
      const key = `u ${system.id} ${group.id ?? ''}`
      nodes.push({ key, kind: 'sub-system', name: group.name, x: COLUMNS['sub-system'] * way, y: middle, parent: only ? null : systemKey, systemId: system.id, id: group.id ?? '', side })
      let at = middle - branches.reduce((n, b) => n + b.height, 0) / 2
      for (const { agent, playbooks, height: branchHeight } of branches) {
        const agentKey = agent && `a ${system.id} ${agent.id}`
        if (agent) nodes.push({ key: agentKey!, kind: 'agent', name: agent.name, x: COLUMNS.agent * way, y: at + branchHeight / 2, parent: key, systemId: system.id, id: agent.id, side })
        const first = at + (branchHeight - playbooks.length * ROW) / 2 + ROW / 2
        playbooks.forEach((p, i) => nodes.push({
          key: `p ${system.id} ${p.id}`, kind: kindOf(p), name: p.name, x: COLUMNS.playbook * way, y: first + i * ROW, parent: agentKey ?? key, systemId: system.id, id: p.id, side,
        }))
        at += branchHeight
      }
      top += height
    }
  }
  return nodes
}

/** The smallest box around some nodes. Playbooks in a tree need room for their names. */
export function boundsOf(nodes: MapNode[], pad = 60, names = 0): Bounds {
  const reach = (n: MapNode, side: MapNode['side']) => n.side === side && (n.kind === 'playbook' || n.kind === 'sop') ? names : 0
  return {
    left: Math.min(0, ...nodes.map(n => n.x - reach(n, 'left'))) - pad, right: Math.max(0, ...nodes.map(n => n.x + reach(n, 'right'))) + pad,
    top: Math.min(0, ...nodes.map(n => n.y)) - pad, bottom: Math.max(0, ...nodes.map(n => n.y)) + pad,
  }
}

/** The closest node in the direction of an arrow key. Straight ahead counts for more than to the side. */
export function nextNode(nodes: Pick<MapNode, 'key' | 'x' | 'y'>[], from: string, arrow: string): string | null {
  const at = nodes.find(n => n.key === from)
  const way = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[arrow]
  if (!at || !way) return null
  let best: { key: string; far: number } | null = null
  for (const n of nodes) {
    const [dx, dy] = [n.x - at.x, n.y - at.y]
    const ahead = dx * way[0] + dy * way[1]
    const aside = Math.abs(dx * way[1]) + Math.abs(dy * way[0])
    if (n.key === from || ahead < 1 || aside > ahead * 3) continue
    const far = ahead + aside * 2
    if (!best || far < best.far) best = { key: n.key, far }
  }
  return best?.key ?? null
}

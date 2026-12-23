import { describe, expect, it } from 'vitest'
import { readSystem } from '../../../shared/system/readSystem'
import { groupsOf, layOutCompany, layOutSystem, nextNode, type MapNode } from '../layout'

const playbook = (id: string) => [`.claude/skills/${id}/SKILL.md`, `---\ndescription: ${id}\n---\n`]
const agent = (id: string, skills: string[]) => [`.claude/agents/${id}.md`, `---\ndescription: ${id}\nskills: ${skills.join(', ')}\n---\n`]
const make = (id: string, subs: number, each: number) => ({
  id, name: id, contents: readSystem(Object.fromEntries([
    ...Array.from({ length: subs }, (_, s) => Array.from({ length: each }, (_, p) => playbook(`part${s}__task-${p}-${p % 3 ? 'playbook' : 'sop'}`))).flat(),
    agent('first-agent', ['part0__task-1-playbook', 'part0__task-2-playbook']),
    // Runs one that the first agent already runs, and one that doesn't exist.
    agent('second-agent', ['part0__task-1-playbook', 'part0__gone-playbook']),
  ])),
})
const closest = (nodes: MapNode[]) => {
  let least = Infinity
  nodes.forEach((a, i) => { for (let j = i + 1; j < nodes.length; j++) least = Math.min(least, Math.hypot(a.x - nodes[j].x, a.y - nodes[j].y)) })
  return least
}
const keys = (nodes: MapNode[]) => nodes.map(n => n.key)

describe('the company in rings', () => {
  it.each([['one small system', [make('a', 1, 1)]], ['a normal company', [make('a', 6, 11), make('b', 9, 6), make('c', 6, 5), make('d', 5, 3)]], ['a very full one', Array.from({ length: 9 }, (_, i) => make(`s${i}`, 12, 30))]])(
    'shows everything exactly once without overlaps, for %s', (_, systems) => {
      const { nodes } = layOutCompany('Larkspur Bakery', systems)
      expect(new Set(keys(nodes)).size).toBe(nodes.length)
      const leaves = nodes.filter(n => n.kind === 'playbook' || n.kind === 'sop')
      expect(leaves).toHaveLength(systems.reduce((n, s) => n + s.contents.playbooks.length, 0))
      expect(nodes.filter(n => n.kind === 'agent')).toHaveLength(systems.length * 2)
      const known = new Set(keys(nodes))
      expect(nodes.filter(n => n.parent && !known.has(n.parent))).toEqual([])
      if (leaves.length > 1) expect(closest(leaves)).toBeGreaterThan(10)
      const subs = nodes.filter(n => n.kind === 'sub-system')
      if (subs.length > 1) expect(closest(subs)).toBeGreaterThan(40)
    })
})

describe('one system as a tree', () => {
  const system = make('a', 6, 8)
  const show = { agents: true, playbooks: true, sops: true }

  it('uses both sides about evenly and leaves room between names', () => {
    const nodes = layOutSystem(system, { show, closed: [] })
    expect(nodes.filter(n => n.kind === 'sub-system' && n.side === 'left')).toHaveLength(3)
    for (const side of ['left', 'right']) {
      const ys = nodes.filter(n => n.side === side && (n.kind === 'playbook' || n.kind === 'sop')).map(n => n.y).sort((a, b) => a - b)
      expect(Math.min(...ys.slice(1).map((y, i) => y - ys[i]))).toBeGreaterThanOrEqual(25)
    }
  })

  it('hides what was turned off, and moves an agent’s playbooks to their sub-system', () => {
    const nodes = layOutSystem(system, { show: { agents: false, playbooks: true, sops: false }, closed: ['part1'] })
    expect(nodes.some(n => n.kind === 'agent' || n.kind === 'sop')).toBe(false)
    expect(nodes.find(n => n.key === 'p a part0__task-1-playbook')?.parent).toBe('u a part0')
    expect(nodes.some(n => n.key.startsWith('p a part1__'))).toBe(false)
    expect(keys(nodes)).toContain('u a part1')
  })

  it('can show one sub-system alone', () => {
    const nodes = layOutSystem(system, { show, closed: [], only: 'part2' })
    expect(nodes.filter(n => n.kind === 'sub-system').map(n => n.id)).toEqual(['part2'])
    expect(nodes.every(n => n.side === 'right')).toBe(true)
  })
})

it('keeps a playbook that names no known sub-system', () => {
  const contents = readSystem(Object.fromEntries([playbook('loose-playbook')]))
  expect(groupsOf(contents).flatMap(g => g.branches.flatMap(b => b.playbooks.map(p => p.id)))).toEqual(['loose-playbook'])
})

it('moves to the closest thing in the direction of an arrow key', () => {
  const nodes = [{ key: 'middle', x: 0, y: 0 }, { key: 'right', x: 50, y: 5 }, { key: 'far right', x: 90, y: 0 }, { key: 'above', x: 10, y: -40 }]
  expect(nextNode(nodes, 'middle', 'ArrowRight')).toBe('right')
  expect(nextNode(nodes, 'middle', 'ArrowUp')).toBe('above')
  expect(nextNode(nodes, 'middle', 'ArrowLeft')).toBeNull()
  expect(nextNode(nodes, 'middle', 'Enter')).toBeNull()
})

import type { WholeCompany } from '../hooks/useEverySystem'
import { agentSubSystem } from './describeFile'

export type FoundKind = 'playbook' | 'sop' | 'agent' | 'person' | 'system' | 'sub-system' | 'file'

export interface Found {
  key: string
  kind: FoundKind
  title: string
  detail: string
  /** Where choosing it goes. */
  to: string
  color?: string
}

export interface FoundGroup { name: string; items: Found[] }

const MOST = 6

/** A link that opens one file in its system. */
export const fileLink = (systemId: string, path: string): string => `/system/${systemId}?open=${encodeURIComponent(path)}`
export const subSystemLink = (systemId: string, subSystemId: string): string => `/system/${systemId}/sub/${encodeURIComponent(subSystemId)}`

/**
 * How well some text answers a search: every word has to be there. Names count for more than
 * descriptions, and the start of a word for more than the middle.
 */
export function rank(words: string[], name: string, detail = ''): number {
  let total = 0
  const title = name.toLowerCase()
  const rest = detail.toLowerCase()
  for (const word of words) {
    const at = title.indexOf(word)
    if (at === 0) total += 10
    else if (at > 0) total += /[\s\-_/.]/.test(title[at - 1]) ? 7 : 4
    else if (rest.includes(word)) total += 1
    else return 0
  }
  return total
}

/** Everything whose name or description matches, best first, in the groups people think in. */
export function searchEverything(query: string, whole: WholeCompany): FoundGroup[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const found: Record<'playbooks' | 'who' | 'where', (Found & { score: number })[]> = { playbooks: [], who: [], where: [] }
  const add = (group: keyof typeof found, item: Found, about = '') => {
    const score = rank(words, item.title, `${item.detail} ${about}`)
    if (score) found[group].push({ ...item, score })
  }

  for (const s of whole.systems) {
    const subSystemName = (id: string | null) => s.contents.subSystems.find(sub => sub.id === id)?.name
    const place = (id: string | null) => [s.name, subSystemName(id)].filter(Boolean).join(' › ')
    add('where', { key: `s ${s.id}`, kind: 'system', title: s.name, detail: 'System', to: `/system/${s.id}`, color: s.color }, s.about?.summary ?? '')
    for (const sub of s.contents.subSystems) {
      add('where', { key: `u ${s.id} ${sub.id}`, kind: 'sub-system', title: sub.name, detail: `Sub-system in ${s.name}`, to: subSystemLink(s.id, sub.id) })
    }
    for (const p of s.contents.playbooks) {
      const runBy = s.contents.agents.find(a => a.playbooks.includes(p.id))
      add('playbooks', {
        key: `p ${s.id} ${p.id}`, kind: p.kind, title: p.name, to: fileLink(s.id, p.path),
        detail: [place(p.subSystem), runBy && `run by ${runBy.name}`].filter(Boolean).join(' · '),
      }, `${p.id} ${p.description}`)
    }
    for (const a of s.contents.agents) {
      const count = a.playbooks.length
      add('who', {
        key: `a ${s.id} ${a.id}`, kind: 'agent', title: a.name, to: fileLink(s.id, a.path),
        detail: `${place(agentSubSystem(a, s.contents))} · ${count} ${count === 1 ? 'playbook' : 'playbooks'}`,
      }, `${a.id} ${a.description}`)
    }
  }
  for (const p of whole.people) {
    add('who', { key: `h ${p.login}`, kind: 'person', title: p.name, detail: p.role === 'admin' ? 'Admin' : p.role === 'manager' ? 'Manager' : 'User', to: `/people/${encodeURIComponent(p.login)}` }, p.login)
  }

  const best = (group: keyof typeof found): Found[] =>
    found[group].sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, MOST).map(({ score: _, ...item }) => item)
  return [
    { name: 'Playbooks', items: best('playbooks') },
    { name: 'Agents & people', items: best('who') },
    { name: 'Systems', items: best('where') },
  ].filter(g => g.items.length > 0)
}

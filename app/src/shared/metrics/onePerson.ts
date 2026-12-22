import type { Person } from '../company/schema'
import type { Results } from './format'

const words = (text: string): string => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `

/** Ways a metric says it's split up by person. */
const SPLIT = /\b(by|per|each|every) (person|employee|teammate|team member|rep|closer|coach|guide|agent owner|manager|staff member)\b/

/**
 * Metrics about one person stay out of Atlas. This finds the ones that name somebody on the team or
 * are split up by person. It can't know a name that isn't in the settings, so each system's own
 * scripts leave those numbers out first.
 */
export function aboutOnePerson(results: Results, people: Pick<Person, 'github' | 'name'>[]): string[] {
  const names = people.flatMap((p) => [p.name, p.github]).map(words).filter((n) => n.trim())
  const found = results.values.filter((v) => {
    const says = [v.metric, v.name ?? ''].map(words)
    return says.some((s) => SPLIT.test(s) || names.some((n) => s.includes(n)))
  })
  return [...new Set(found.map((v) => v.metric))]
}

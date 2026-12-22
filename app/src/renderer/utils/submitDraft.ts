import type { ReviewPlan, Reviewer } from '../../shared/company/review'
import type { ChangedFile } from '../../shared/drafts/submitCheck'
import type { System } from '../../shared/system/readSystem'
import { describeFile } from './describeFile'

const DID = { added: 'Added', changed: 'Changed', removed: 'Removed' }

/** A file the way people talk about it: “Grade the standard” rather than SKILL.md. */
export function nameOf(path: string, system?: System): string {
  const skill = /^\.claude\/skills\/([^/]+)\/(.+)$/.exec(path)
  if (!skill || skill[2] === 'SKILL.md') {
    const { title, type, subSystem } = describeFile(path, system)
    return type === 'Readme' && subSystem ? `${subSystem.name} readme` : title
  }
  return `${describeFile(`.claude/skills/${skill[1]}/SKILL.md`, system).title}: ${describeFile(skill[2], undefined).title}`
}

/** A start on “What changed”, so nobody faces an empty box. */
export function summarize(files: ChangedFile[], system?: System): string {
  const lines = files.map(f => `- ${DID[f.change]} ${nameOf(f.path, system)}`)
  return lines.length > 12 ? [...lines.slice(0, 12), `- And ${lines.length - 12} more files`].join('\n') : lines.join('\n')
}

/** Who gets asked before the person changes anything: everyone the draft needs, and anyone already reviewing it. */
export function firstReviewers(plan: ReviewPlan | null, already: string[]): string[] {
  const needed = (plan?.approvals ?? []).flatMap(a => {
    // Someone already on the review may be able to give this approval too.
    if (!a.ask || already.some(login => a.orElse.some(r => r.login.toLowerCase() === login.toLowerCase()))) return []
    return [a.ask.login]
  })
  const seen = new Set<string>()
  return [...already, ...needed].filter(login => !seen.has(login.toLowerCase()) && seen.add(login.toLowerCase()))
}

/** What each person is being asked about, such as “Performance” or “Money”. */
export function askedAbout(login: string, plan: ReviewPlan | null): string[] {
  const is = (r: Reviewer | null) => r?.login.toLowerCase() === login.toLowerCase()
  const approvals = plan?.approvals ?? []
  const theirs = approvals.filter(a => is(a.ask))
  return [...new Set((theirs.length ? theirs : approvals.filter(a => a.orElse.some(is))).map(a => a.about))]
}

/** Approvals nobody chosen so far can give. */
export const stillNeeded = (plan: ReviewPlan | null, chosen: string[]) =>
  (plan?.approvals ?? []).filter(a => a.ask && ![a.ask, ...a.orElse].some(r => chosen.some(login => login.toLowerCase() === r.login.toLowerCase())))

export const names = (people: Reviewer[]): string =>
  people.length < 2 ? people.map(p => p.name).join('') : `${people.slice(0, -1).map(p => p.name).join(', ')} and ${people[people.length - 1].name}`

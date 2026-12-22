import type { DraftReadRequest } from '../shared/api/ask'
import type { Person } from '../shared/company/schema'
import type { ReviewPlan } from '../shared/company/review'
import { checkOwners } from '../shared/drafts/ownership'
import { checkProperties, type PropertyRules } from '../shared/drafts/propertyRules'
import { checkFiles, type Check, type ChangedFile, type SubmitCheck } from '../shared/drafts/submitCheck'
import { baseName } from './draftOps'
import { openRepo } from './git'
import { prepareRemoteAuth } from './gitAuth'
import { takeTurns } from './gitLock'
import { PlainError } from './plainError'
import { changedFiles, filesIn, findInDraft, insideOf, textBefore } from './submitCheck'
import { liveProjects } from './work'

/** What the company's settings ask of the drafts in one system. */
export interface DraftRules extends PropertyRules {
  people: Person[]
  /** Whether new agents and jobs need an owner and an approved project. */
  needOwners: boolean
}

interface Options {
  /** Null for a system that isn't in a company's settings. */
  rulesFor: (folder: string) => Promise<DraftRules | null>
  planFor: (folder: string, files: string[]) => Promise<ReviewPlan | null>
  /** The system's id in the company's settings. */
  systemFor: (folder: string) => Promise<string | null>
  token: () => string | null
}

/** Claude reads documents and settings, and no more than it can take in at once. */
const READS = /\.(md|ya?ml|json|txt)$/i
const MOST_FILES = 40
const MOST_TEXT = 200_000

/** Shown to people as is. */
export class NotReadyError extends PlainError {
  constructor({ problems: [first, ...more] }: Check) {
    super(`This can’t go live yet. ${first.file}: ${first.message}${more.length ? ` There ${more.length === 1 ? 'is 1 more file' : `are ${more.length} more files`} like it.` : ''}`)
  }
}

export type DraftChecks = ReturnType<typeof makeDraftChecks>

/** Everything Atlas looks at in a draft, before it's sent and again before it's published. */
export function makeDraftChecks({ rulesFor, planFor, systemFor, token }: Options) {
  const ownersIn = async (folder: string, files: ChangedFile[], read: (path: string) => string | null, rules: DraftRules | null): Promise<Check | null> =>
    rules?.needOwners ? checkOwners(files, read, { people: rules.people, projects: await liveProjects(folder) }) : null

  const look = async (folder: string, files: ChangedFile[], { read, exists }: { read: (path: string) => string | null; exists: (path: string) => boolean }): Promise<Check[]> => {
    const rules = await rulesFor(folder)
    const owners = await ownersIn(folder, files, read, rules)
    return [...owners ? [owners] : [], ...checkFiles(files, read, exists), ...rules ? [checkProperties(files, read, rules)] : []]
  }

  /** Stop when a new agent or job in this version of the draft isn't ready. */
  const needOwners = async (folder: string, version: string): Promise<void> => {
    const rules = await rulesFor(folder)
    if (!rules?.needOwners) return
    const files = await changedFiles(folder, version)
    const owners = await ownersIn(folder, files, (await filesIn(folder, version, files)).read, rules)
    if (owners?.problems.length) throw new NotReadyError(owners)
  }

  /** Get a draft that's in review, and the newest Live Version, without opening either. */
  const fetchReview = (folder: string, number: number): Promise<string> => takeTurns(folder, async () => {
    if (!Number.isInteger(number) || number < 1) throw new Error('not a review number')
    const git = openRepo(folder)
    await prepareRemoteAuth(git, token() ?? undefined)
    const kept = `refs/atlas/reviews/${number}`
    const base = baseName((await git.branch(['-a'])).all.map((b) => b.replace('remotes/origin/', '')))
    await git.raw(['fetch', '--no-tags', 'origin', `+refs/heads/${base}:refs/remotes/origin/${base}`, `+refs/pull/${number}/head:${kept}`])
    return (await git.revparse([kept])).trim()
  })

  return {
    /** A draft as it is in its folder, for whoever is about to send it. */
    async draft(folder: string): Promise<SubmitCheck> {
      const files = await changedFiles(folder)
      return {
        files,
        plan: await planFor(folder, files.map((f) => f.path)),
        checks: await look(folder, files, insideOf(folder)),
        found: await findInDraft(folder),
      }
    },
    /** A draft as it was sent, for whoever approves it. */
    async review(folder: string, number: number): Promise<Pick<SubmitCheck, 'files' | 'checks' | 'found'>> {
      const version = await fetchReview(folder, number)
      const files = await changedFiles(folder, version)
      return { files, checks: await look(folder, files, await filesIn(folder, version, files)), found: await findInDraft(folder, version) }
    },
    /** What a draft changes, for Claude to read. Null when it can't leave this computer yet, or isn't in a company. */
    async changes(folder: string): Promise<Omit<DraftReadRequest, 'title'> | null> {
      const system = await systemFor(folder)
      if (!system || (await findInDraft(folder)).some((t) => t.level === 'key')) return null
      const files = (await changedFiles(folder)).filter((f) => READS.test(f.path)).slice(0, MOST_FILES)
      const { read } = insideOf(folder)
      const texts = await Promise.all(files.map(async ({ path, change }) => ({
        path,
        before: change === 'added' ? null : await textBefore(folder, path),
        after: change === 'removed' ? null : read(path),
      })))
      return texts.length ? { system, files: texts.filter((t) => (t.before?.length ?? 0) + (t.after?.length ?? 0) < MOST_TEXT) } : null
    },
    beforeSending: (folder: string): Promise<void> => needOwners(folder, 'HEAD'),
    /** Drafts can also be sent from outside Atlas, so they're looked at again here. `version` is the one that will be published. */
    async beforePublishing(folder: string, number: number, version: string): Promise<void> {
      if (!(await rulesFor(folder))?.needOwners) return
      await fetchReview(folder, number)
      await needOwners(folder, version)
    },
  }
}

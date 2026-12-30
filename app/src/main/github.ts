import { listDraftFolders } from './draftFolders'
import { openRepo } from './git'
import { tokenStore } from './tokenStore'
import { parseOwnerRepo } from './githubUrl'
import { parsePatch } from './diffParse'
import { prepareRemoteAuth } from './gitAuth'
import { PlainError } from './plainError'

const API = 'https://api.github.com'

class TokenError extends PlainError {
  constructor() { super('You’re signed out. Sign in again from Settings.') }
}

export class UnsentWorkError extends PlainError {
  constructor() { super('This draft has changes that aren’t in the review yet. Open the draft, choose “Add to review”, then publish.') }
}

/** GitHub turns away an app that asks too much at once, and a busy company has hundreds of things to read. */
const AT_ONCE = 12
let asking = 0
const queue: (() => void)[] = []
async function inTurn<T>(ask: () => Promise<T>): Promise<T> {
  if (asking >= AT_ONCE) await new Promise<void>(go => queue.push(go))
  else asking++
  // Whoever is next takes over this place, so the count stays the same.
  try { return await ask() } finally { const next = queue.shift(); if (next) next(); else asking-- }
}

const gh = (path: string, init: RequestInit = {}): Promise<unknown> => inTurn(() => askGitHub(path, init))

async function askGitHub(path: string, init: RequestInit): Promise<unknown> {
  const token = tokenStore().getToken()
  if (!token) throw new TokenError()
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', ...(init.headers || {}) },
  })
  if (res.status === 401) { tokenStore().clearToken(); throw new TokenError() }
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${await res.text()}`)
  return res.status === 204 ? null : res.json()
}

async function ghGraphql(query: string, variables: Record<string, unknown>): Promise<unknown> {
  const token = tokenStore().getToken()
  if (!token) throw new TokenError()
  const res = await fetch(`${API}/graphql`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  })
  if (res.status === 401) { tokenStore().clearToken(); throw new TokenError() }
  if (!res.ok) throw new Error(`GitHub GraphQL ${res.status}: ${await res.text()}`)
  const json = await res.json() as { data?: unknown; errors?: { message: string }[] }
  if (json.errors?.length) throw new Error(json.errors.map(e => e.message).join('; '))
  return json.data
}

/** GraphQL global node id for a PR — required by the draft mutations (REST can't toggle draft). */
async function prNodeId(repoPath: string, num: number): Promise<string> {
  const { owner, repo } = await ownerRepo(repoPath)
  const pr = await gh(`/repos/${owner}/${repo}/pulls/${num}`) as { node_id: string }
  return pr.node_id
}

/** Pull a submitted PR back to draft so the author can keep working before re-requesting review. */
export async function convertToDraft(repoPath: string, num: number): Promise<void> {
  const id = await prNodeId(repoPath, num)
  await ghGraphql('mutation($id:ID!){ convertPullRequestToDraft(input:{pullRequestId:$id}){ clientMutationId } }', { id })
}

/** Mark a draft PR ready for review again (the inverse of convertToDraft). */
export async function markReadyForReview(repoPath: string, num: number): Promise<void> {
  const id = await prNodeId(repoPath, num)
  await ghGraphql('mutation($id:ID!){ markPullRequestReadyForReview(input:{pullRequestId:$id}){ clientMutationId } }', { id })
}

async function ownerRepo(repoPath: string): Promise<{ owner: string; repo: string }> {
  const url = (await openRepo(repoPath).remote(['get-url', 'origin']))?.trim() || ''
  const or = parseOwnerRepo(url)
  if (!or) throw new PlainError('This system isn’t connected to your company yet.')
  return or
}

type RawPr = { number: number; title: string; state: string; merged_at: string | null; html_url: string; body: string | null; draft?: boolean; requested_reviewers?: { login: string }[] | null }

/**
 * Pure: pick the *active* PR for a branch from a `state=all` list.
 * Prefers an open PR (GitHub allows only one open PR per head/base). A closed-but-not-merged
 * PR is finished, so we return null — the branch should be treated as having no active PR, so a
 * re-submit starts a fresh review instead of trying to reopen a dead one.
 */
export function pickActivePr(list: RawPr[]): { number: number; title: string; url: string; state: string; body: string; draft: boolean; requestedReviewers: string[] } | null {
  const p = list.find(x => x.state === 'open') ?? list[0]
  if (!p) return null
  if (p.state !== 'open' && !p.merged_at) return null   // closed, not merged → no active PR
  return {
    number: p.number, title: p.title, url: p.html_url,
    state: p.merged_at ? 'MERGED' : p.state.toUpperCase(), body: p.body || '',
    draft: !!p.draft,
    requestedReviewers: (p.requested_reviewers ?? []).map(u => u.login),
  }
}

export type ReviewState = 'in_review' | 'changes_requested' | 'approved'

export interface ReviewSummary {
  state: ReviewState
  approvedBy: string[]
  changesRequestedBy: string[]
  pending: string[]      // currently-requested reviewers (may include re-requested)
  reviewers: string[]    // everyone involved (union), for pre-selecting on re-submit
}

/**
 * Pure: reduce a PR's reviews + currently-requested reviewers into one review state.
 *
 * Each reviewer's *latest* decisive review counts (a DISMISSED review clears them). A reviewer who
 * is currently re-requested is treated as **pending** — their earlier verdict is superseded (this
 * is what happens after the author re-submits following a change request).
 *
 * Precedence, so status never depends on who reviewed last:
 *   1. any outstanding "changes requested"  → `changes_requested` (blocks publish, beats approvals)
 *   2. else at least one approval            → `approved` (one approval is enough)
 *   3. else                                  → `in_review`
 */
export function reviewSummary(
  reviews: { state: string; user: { login: string } }[],
  requestedReviewers: string[],
): ReviewSummary {
  const latestByUser = new Map<string, string>()
  for (const r of reviews) {
    if (r.state === 'APPROVED' || r.state === 'CHANGES_REQUESTED') latestByUser.set(r.user.login, r.state)
    else if (r.state === 'DISMISSED') latestByUser.set(r.user.login, 'DISMISSED')
  }
  const pendingSet = new Set(requestedReviewers)
  const approvedBy: string[] = []
  const changesRequestedBy: string[] = []
  for (const [login, s] of latestByUser) {
    if (pendingSet.has(login)) continue   // re-requested → pending; old verdict no longer counts
    if (s === 'APPROVED') approvedBy.push(login)
    else if (s === 'CHANGES_REQUESTED') changesRequestedBy.push(login)
  }
  const state: ReviewState =
    changesRequestedBy.length > 0 ? 'changes_requested'
      : approvedBy.length > 0 ? 'approved'
        : 'in_review'
  const reviewers = [...new Set([...approvedBy, ...changesRequestedBy, ...requestedReviewers])]
  return { state, approvedBy, changesRequestedBy, pending: requestedReviewers, reviewers }
}

export interface ReviewerDetail {
  name: string
  status: 'approved' | 'changes_requested' | 'pending'
  at?: string   // ISO submitted_at of the decisive review (approved / changes only)
}

/**
 * Per-reviewer status with display names and timestamps, for the publish confirmation UI.
 * Names are resolved (and cached) via resolveUserName; `at` is the reviewer's latest decisive
 * review time. Order: approvals first, then changes-requested, then still-pending.
 */
async function buildReviewDetails(
  reviews: { state: string; user: { login: string }; submitted_at?: string }[],
  summary: ReviewSummary,
): Promise<ReviewerDetail[]> {
  const latestAt = new Map<string, string>()
  for (const r of reviews) {
    if ((r.state === 'APPROVED' || r.state === 'CHANGES_REQUESTED') && r.submitted_at) latestAt.set(r.user.login, r.submitted_at)
  }
  const rows: { login: string; status: ReviewerDetail['status']; at?: string }[] = [
    ...summary.approvedBy.map(login => ({ login, status: 'approved' as const, at: latestAt.get(login) })),
    ...summary.changesRequestedBy.map(login => ({ login, status: 'changes_requested' as const, at: latestAt.get(login) })),
    ...summary.pending
      .filter(login => !summary.approvedBy.includes(login) && !summary.changesRequestedBy.includes(login))
      .map(login => ({ login, status: 'pending' as const })),
  ]
  return Promise.all(rows.map(async r => ({ name: await resolveUserName(r.login), status: r.status, at: r.at })))
}

type Rule = { type: string; ruleset_id?: number }

/**
 * Whether GitHub lets this person publish without an approval: they administer the system, and every
 * rule that asks for one lets them past it. GitHub still has the last word when they publish.
 */
export async function canSkipApproval(repoPath: string): Promise<boolean> {
  try {
    const { owner, repo } = await ownerRepo(repoPath)
    const info = await gh(`/repos/${owner}/${repo}`) as { default_branch: string; permissions?: { admin?: boolean } }
    if (!info.permissions?.admin) return false
    const rules = await gh(`/repos/${owner}/${repo}/rules/branches/${encodeURIComponent(info.default_branch)}`) as Rule[]
    const ids = [...new Set(rules.filter(r => r.type === 'pull_request').map(r => r.ruleset_id))]
    const bypass = await Promise.all(ids.map(async id =>
      (await gh(`/repos/${owner}/${repo}/rulesets/${id}`) as { current_user_can_bypass?: string }).current_user_can_bypass))
    return bypass.every(b => b === 'always' || b === 'pull_requests_only')
  } catch {
    return false   // can't tell, so ask for an approval as usual
  }
}

/** Send the open draft for review, in the review it already has if there is one. */
export async function createPR(repoPath: string, title: string, body: string, reviewers: string[]) {
  const { owner, repo } = await ownerRepo(repoPath)
  const branch = (await openRepo(repoPath).status()).current
  const base = (await openRepo(repoPath).branch()).all.includes('main') ? 'main' : 'master'

  // GitHub allows one open review per draft. Someone else, or Claude, may have started it already.
  const [open] = await gh(`/repos/${owner}/${repo}/pulls?head=${encodeURIComponent(`${owner}:${branch}`)}&base=${base}&state=open`) as RawPr[]
  if (open) {
    // The person couldn't see what it says when they wrote theirs, so keep both.
    const written = open.body?.trim() ?? ''
    const both = !written || written.includes(body.trim()) ? written || body : `${written}\n\n${body}`
    await updatePR(repoPath, open.number, open.title, both, reviewers)
    if (open.draft) await markReadyForReview(repoPath, open.number)
    return { url: open.html_url }
  }

  const pr = await gh(`/repos/${owner}/${repo}/pulls`, { method: 'POST', body: JSON.stringify({ title, body: body || '', head: branch, base }) }) as { number: number; html_url: string }
  if (reviewers.length) {
    try { await gh(`/repos/${owner}/${repo}/pulls/${pr.number}/requested_reviewers`, { method: 'POST', body: JSON.stringify({ reviewers }) }) } catch { /* reviewer request is best-effort */ }
  }
  return { url: pr.html_url }
}

/** What each version of a draft changes. A version never changes, so it's only read once. */
const filesOf = new Map<string, string[]>()
async function filesIn(owner: string, repo: string, number: number, version: string): Promise<string[]> {
  const key = `${owner}/${repo}#${number}@${version}`
  const known = filesOf.get(key)
  if (known) return known
  const files = (await gh(`/repos/${owner}/${repo}/pulls/${number}/files?per_page=100`) as { filename: string }[]).map(f => f.filename)
  filesOf.set(key, files)
  return files
}

export async function listPRs(repoPath: string) {
  const { owner, repo } = await ownerRepo(repoPath)
  const skipApproval = canSkipApproval(repoPath)
  const prs = await gh(`/repos/${owner}/${repo}/pulls?state=open&per_page=100`) as Array<{ number: number; title: string; state: string; draft?: boolean; user: { login: string }; created_at: string; updated_at: string; head: { ref: string; sha: string }; html_url: string; body: string | null; requested_reviewers: { login: string }[] | null }>
  return Promise.all(prs.map(async p => {
    const [files, reviews] = await Promise.all([
      filesIn(owner, repo, p.number, p.head.sha),
      gh(`/repos/${owner}/${repo}/pulls/${p.number}/reviews`) as Promise<{ state: string; user: { login: string }; submitted_at?: string }[]>,
    ])
    const review = reviewSummary(reviews, (p.requested_reviewers ?? []).map(u => u.login))
    return {
      number: p.number, title: p.title, state: p.state.toUpperCase(),
      author: { login: p.user.login, name: p.user.login }, createdAt: p.created_at, updatedAt: p.updated_at,
      draft: !!p.draft, files,
      headRefName: p.head.ref,
      reviewState: review.state, approvedBy: review.approvedBy, changesRequestedBy: review.changesRequestedBy,
      reviewDetails: await buildReviewDetails(reviews, review),
      url: p.html_url, changedFiles: files.length,
      body: p.body || '', requestedReviewers: review.pending, reviewers: review.reviewers,
      canSkipApproval: !p.draft && await skipApproval,
    }
  }))
}

export async function prStatus(repoPath: string) {
  const branch = (await openRepo(repoPath).status()).current
  if (!branch || branch === 'main' || branch === 'master') return { hasPR: false }
  const { owner, repo } = await ownerRepo(repoPath)
  const list = await gh(`/repos/${owner}/${repo}/pulls?head=${owner}:${branch}&state=all`) as RawPr[]
  const active = pickActivePr(list)
  if (!active) return { hasPR: false }
  const reviews = await gh(`/repos/${owner}/${repo}/pulls/${active.number}/reviews`) as { state: string; user: { login: string }; submitted_at?: string }[]
  const review = reviewSummary(reviews, active.requestedReviewers)
  const skipApproval = active.state === 'OPEN' && !active.draft && await canSkipApproval(repoPath)
  return { hasPR: true, pr: { ...active, canSkipApproval: skipApproval, reviewState: review.state, approvedBy: review.approvedBy, changesRequestedBy: review.changesRequestedBy, reviewers: review.reviewers, reviewDetails: await buildReviewDetails(reviews, review) } }
}

export async function checkMerged(repoPath: string) {
  const branch = (await openRepo(repoPath).status()).current
  if (!branch || branch === 'main' || branch === 'master') return { merged: false }
  const { owner, repo } = await ownerRepo(repoPath)
  const list = await gh(`/repos/${owner}/${repo}/pulls?head=${owner}:${branch}&state=all`) as Array<{ number: number }>
  if (!list[0]) return { merged: false }
  const pr = await gh(`/repos/${owner}/${repo}/pulls/${list[0].number}`) as { merged: boolean }
  return { merged: pr.merged, branch }
}

/** The review a draft was published with, if it was. Its own copy may be gone by then. */
export async function publishedDraft(repoPath: string, branch: string): Promise<{ number: number; title: string; by: string; at: string } | null> {
  const { owner, repo } = await ownerRepo(repoPath)
  const list = await gh(`/repos/${owner}/${repo}/pulls?head=${encodeURIComponent(`${owner}:${branch}`)}&state=closed`) as { number: number; title: string; merged_at: string | null; user: { login: string } }[]
  const merged = list.find(p => p.merged_at)
  return merged ? { number: merged.number, title: merged.title, by: merged.user.login, at: merged.merged_at! } : null
}

export async function prFiles(repoPath: string, num: number): Promise<string[]> {
  const { owner, repo } = await ownerRepo(repoPath)
  const files = await gh(`/repos/${owner}/${repo}/pulls/${num}/files?per_page=100`) as { filename: string }[]
  return files.map(f => f.filename)
}

export async function prFileDiff(repoPath: string, num: number, filePath: string) {
  const { owner, repo } = await ownerRepo(repoPath)
  const files = await gh(`/repos/${owner}/${repo}/pulls/${num}/files?per_page=100`) as { filename: string; patch?: string }[]
  const f = files.find(x => x.filename === filePath)
  return { lines: parsePatch(f?.patch) }
}

export async function prFileContent(repoPath: string, num: number, filePath: string) {
  const { owner, repo } = await ownerRepo(repoPath)
  const pr = await gh(`/repos/${owner}/${repo}/pulls/${num}`) as { head: { sha: string } }
  const file = await gh(`/repos/${owner}/${repo}/contents/${encodeURIComponent(filePath)}?ref=${pr.head.sha}`) as { content?: string }
  const content = file.content ? Buffer.from(file.content, 'base64').toString('utf-8') : ''
  return { content }
}

export async function reviewPR(repoPath: string, num: number, action: 'approve' | 'request-changes', body: string) {
  const { owner, repo } = await ownerRepo(repoPath)
  const event = action === 'approve' ? 'APPROVE' : 'REQUEST_CHANGES'
  await gh(`/repos/${owner}/${repo}/pulls/${num}/reviews`, { method: 'POST', body: JSON.stringify({ event, body: body || '' }) })
}

/**
 * Work on this computer that the review doesn't have. Publishing lets go of the local draft
 * afterwards, so anything not sent yet would be lost.
 */
async function hasUnsentWork(repoPath: string, branch: string, sentSha: string): Promise<boolean> {
  const git = openRepo(repoPath)
  for (const draft of await listDraftFolders(repoPath)) {
    if (draft.branch === branch && !(await openRepo(draft.folder).status()).isClean()) return true
  }
  if (!(await git.branchLocal()).all.includes(branch)) return false
  const unsent = async () => (await git.raw(['rev-list', '--count', branch, '--not', sentSha])).trim() !== '0'
  try { return await unsent() } catch {
    // The review has newer changes that aren't on this computer yet.
    await prepareRemoteAuth(git, tokenStore().getToken() ?? undefined)
    await git.raw(['fetch', 'origin', branch])
    return unsent()
  }
}

/** The version of a draft that's about to go live. `check` stops it by throwing. */
export async function versionToPublish(repoPath: string, num: number, check?: (version: string) => Promise<void>): Promise<{ branch: string; version: string }> {
  const { owner, repo } = await ownerRepo(repoPath)
  const pr = await gh(`/repos/${owner}/${repo}/pulls/${num}`) as { head: { ref: string; sha: string } }
  if (await hasUnsentWork(repoPath, pr.head.ref, pr.head.sha)) throw new UnsentWorkError()
  await check?.(pr.head.sha)
  return { branch: pr.head.ref, version: pr.head.sha }
}

/** Publish a draft. `check` gets the version that's about to go live, and stops it by throwing. */
export async function mergePR(repoPath: string, num: number, check?: (version: string) => Promise<void>) {
  const { owner, repo } = await ownerRepo(repoPath)
  const { branch, version } = await versionToPublish(repoPath, num, check)
  // Naming the version makes GitHub refuse if someone added to the draft since it was looked at.
  await gh(`/repos/${owner}/${repo}/pulls/${num}/merge`, { method: 'PUT', body: JSON.stringify({ merge_method: 'squash', sha: version }) })
  // Deleting the merged branch is best-effort (may be protected or already gone).
  try { await gh(`/repos/${owner}/${repo}/git/refs/heads/${branch}`, { method: 'DELETE' }) } catch { /* ignore */ }
}

export async function latestReview(repoPath: string, num: number) {
  const { owner, repo } = await ownerRepo(repoPath)
  const reviews = await gh(`/repos/${owner}/${repo}/pulls/${num}/reviews`) as { state: string; body: string; user: { login: string } }[]
  const decisive = [...reviews].reverse().find(r => r.state === 'APPROVED' || r.state === 'CHANGES_REQUESTED')
  if (!decisive) return null
  return { state: decisive.state, body: decisive.body || '', authorName: await resolveUserName(decisive.user.login) }
}

export async function updatePR(repoPath: string, num: number, title: string, body: string, reviewers: string[]) {
  const { owner, repo } = await ownerRepo(repoPath)
  await gh(`/repos/${owner}/${repo}/pulls/${num}`, { method: 'PATCH', body: JSON.stringify({ title, body: body || '' }) })
  if (reviewers.length) {
    try { await gh(`/repos/${owner}/${repo}/pulls/${num}/requested_reviewers`, { method: 'POST', body: JSON.stringify({ reviewers }) }) } catch { /* best-effort */ }
  }
}

export async function collaborators(repoPath: string) {
  const { owner, repo } = await ownerRepo(repoPath)
  const cols = await gh(`/repos/${owner}/${repo}/collaborators?per_page=100`) as { login: string }[]
  return cols.map(c => ({ login: c.login, name: c.login }))
}

export function isTokenError(e: unknown): boolean { return e instanceof TokenError }

/** Count of open PRs in this repo where `login` is a requested reviewer (i.e. awaiting their review). One API call. */
export async function reviewRequestCount(repoPath: string, login: string): Promise<number> {
  const { owner, repo } = await ownerRepo(repoPath)
  const prs = await gh(`/repos/${owner}/${repo}/pulls?state=open&per_page=50`) as Array<{ requested_reviewers?: { login: string }[] }>
  return prs.filter(p => (p.requested_reviewers ?? []).some(u => u.login === login)).length
}

export type FileWatcher = { number: number; author: string; title: string; branch: string }

type WatcherPR = { number: number; title: string; headRefName: string; author: { login: string } }

/** Pure: open PRs not on `currentBranch` whose file set includes `relPath` (author kept as login). */
export function selectWatchers(
  prs: WatcherPR[],
  filesByPr: Record<number, string[]>,
  currentBranch: string | null,
  relPath: string,
): { number: number; login: string; title: string; branch: string }[] {
  return prs
    .filter(p => p.headRefName !== currentBranch)
    .filter(p => (filesByPr[p.number] || []).includes(relPath))
    .map(p => ({ number: p.number, login: p.author.login, title: p.title, branch: p.headRefName }))
}

// Display name for a GitHub login, falling back to the login. Cached per login for the process lifetime.
const nameCache = new Map<string, string>()
async function resolveUserName(login: string): Promise<string> {
  const cached = nameCache.get(login)
  if (cached) return cached
  let name = login
  try {
    const u = await gh(`/users/${login}`) as { name: string | null }
    if (u.name) name = u.name
  } catch { /* offline / rate-limited — fall back to login */ }
  nameCache.set(login, name)
  return name
}

/** Open PRs by others that already touch `relPath`, with author display names resolved. */
export async function fileWatchers(repoPath: string, relPath: string): Promise<FileWatcher[]> {
  const currentBranch = (await openRepo(repoPath).status()).current
  const prs = await listPRs(repoPath)
  const others = prs.filter(p => p.headRefName !== currentBranch)

  const filesByPr: Record<number, string[]> = {}
  for (const p of others) filesByPr[p.number] = await prFiles(repoPath, p.number)

  const picked = selectWatchers(prs as unknown as WatcherPR[], filesByPr, currentBranch, relPath)
  const out: FileWatcher[] = []
  for (const w of picked) {
    out.push({ number: w.number, author: await resolveUserName(w.login), title: w.title, branch: w.branch })
  }
  return out
}

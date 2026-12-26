import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { InboxAction, InboxItemDetail } from '../../shared/api/types'
import type { SubmitCheck } from '../../shared/drafts/submitCheck'
import Button from '../components/Button'
import CheckList from '../components/CheckList'
import PublishConfirmModal from '../components/PublishConfirmModal'
import { ChevronRightIcon, DocIcon } from '../components/SystemIcons'
import { useToast } from '../components/Toast'
import { useUntilDone } from '../hooks/useDraftRead'
import { useOnline } from '../hooks/useOnline'
import { useProfile } from '../hooks/useProfile'
import { serverChanged } from '../hooks/useServer'
import { workChanged } from '../hooks/useWork'
import Card from '../ui/Card'
import Markdown from '../ui/Markdown'
import Pill from '../ui/Pill'
import { PersonShape } from '../ui/Shapes'
import { logCrumb } from '../utils/breadcrumb'
import { ago } from '../utils/clock'
import { describeFile } from '../utils/describeFile'
import { removeDraft } from '../utils/draftStore'
import { openVersion } from '../utils/openVersion'
import { count } from '../utils/when'
import Decided from './Decided'
import DetailHead from './DetailHead'
import GitHubLink from './GitHubLink'
import './Inbox.css'

type Review = Awaited<ReturnType<Window['api']['git']['listPRs']>>['prs'][number]
type Feedback = NonNullable<Awaited<ReturnType<Window['api']['git']['latestReview']>>['review']>
interface Line { type: string; content: string }

/** A system as this needs it: its id in links, its name, and its folder on this computer. */
export interface ReviewPlace { id: string; name: string; folder: string }

function ChangedFile({ folder, number, path }: { folder: string; number: number; path: string }) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<'changes' | 'final'>('changes')
  const [lines, setLines] = useState<Line[] | null>(null)
  const [content, setContent] = useState<string | null>(null)
  const [error, setError] = useState('')
  const isText = /\.mdx?$/i.test(path)

  useEffect(() => {
    if (!open) return
    let gone = false
    setError('')
    if (view === 'changes') void window.api.git.prFileDiff(folder, number, path).then(r => { if (!gone) { if (r.ok) setLines(r.lines); else setError(r.error ?? 'Couldn’t read what changed.') } })
    else void window.api.git.prFileContent(folder, number, path).then(r => { if (!gone) { if (r.ok) setContent(r.content); else setError(r.error ?? 'Couldn’t read this file.') } })
    return () => { gone = true }
  }, [open, view, folder, number, path])

  const { type, title } = describeFile(path, undefined)
  return (
    <div className="changed-file">
      <button type="button" className="row" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <span className="muted"><DocIcon size={16} /></span>
        <span className="row-text"><b>{title}</b><small>{type} · {path}</small></span>
        <span className={`turns${open ? ' open' : ''}`}><ChevronRightIcon size={14} /></span>
      </button>
      {open && (
        <div className="changed-lines">
          <div className="filters" role="group" aria-label="Show">
            <button type="button" className="filter" aria-pressed={view === 'changes'} onClick={() => setView('changes')}>What changed</button>
            <button type="button" className="filter" aria-pressed={view === 'final'} onClick={() => setView('final')}>Updated version</button>
          </div>
          {error ? <p className="card-empty" role="alert">{error}</p>
            : view === 'changes'
              ? lines ? <div className="diff">{lines.filter(l => l.type !== 'header').map((l, i) => <div key={i} className={l.type}>{l.content || ' '}</div>)}</div> : <p className="card-empty">Loading…</p>
              : content === null ? <p className="card-empty">Loading…</p>
                : isText ? <Markdown text={content.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')} /> : <pre className="file-text">{content}</pre>}
        </div>
      )}
    </div>
  )
}

/** What this person can do, when there's no server to say so. GitHub still has the last word. */
function canDo(pr: Review, me: string): InboxAction[] {
  if (pr.author.login.toLowerCase() !== me.toLowerCase()) return ['approve', 'send_back']
  return pr.reviewState === 'approved' || (pr.reviewState === 'in_review' && pr.canSkipApproval) ? ['publish'] : []
}

interface DraftReviewProps {
  place: ReviewPlace
  number: number
  /** The inbox item for it, when it came from the server. */
  item?: InboxItemDetail
  onDecided: (said: string) => void
}

/** One draft that's waiting for approval: why it exists, who decides, what it changes, and what to do with it. */
export default function DraftReview({ place, number, item, onDecided }: DraftReviewProps) {
  const navigate = useNavigate()
  const online = useOnline()
  const { showToast } = useToast()
  const me = useProfile().login
  const [pr, setPr] = useState<Review | null>(null)
  const [read, setRead] = useState<'loading' | 'read' | 'offline'>('loading')
  const [files, setFiles] = useState<string[] | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const { folder } = place
  const [check, setCheck] = useState<Pick<SubmitCheck, 'checks' | 'found'> | { error: string } | null>(null)
  const { value: claude } = useUntilDone(item?.status === 'open' ? 'reviewRead' : null, [item?.id ?? ''])

  const readDraft = useCallback(async () => {
    const [list, diff, last] = await Promise.all([
      window.api.git.listPRs(folder).catch(() => null), window.api.git.prDiff(folder, number).catch(() => null), window.api.git.latestReview(folder, number).catch(() => null),
    ])
    return {
      found: list?.ok ? list.prs.find(p => p.number === number) ?? null : null,
      // A list with nothing in it can also mean GitHub couldn't be reached.
      reached: !!list?.ok && !!diff?.ok,
      files: diff?.ok ? diff.files : null, last: last?.review ?? null,
    }
  }, [folder, number])

  useEffect(() => {
    let gone = false
    setRead('loading')
    void readDraft().then(r => {
      if (gone) return
      setPr(r.found); setFiles(r.files); setFeedback(r.last); setRead(r.reached ? 'read' : 'offline')
    })
    return () => { gone = true }
  }, [readDraft])

  // Asked for again when the draft gets more changes.
  const version = pr?.updatedAt
  useEffect(() => {
    if (!version) return
    let gone = false
    void window.api.system.reviewCheck(folder, number).then(r => { if (!gone) setCheck(r.ok && r.check ? r.check : { error: r.error ?? 'Atlas couldn’t look over this draft.' }) })
    return () => { gone = true }
  }, [folder, number, version])
  const unready = check && 'checks' in check ? check.checks.some(c => c.blocks && c.problems.length > 0) : false

  const details = item?.details.type === 'review_draft' ? item.details : null
  const author = pr?.author ?? (details && { login: details.author, name: item!.from.name ?? details.author })
  const mine = !!author && author.login.toLowerCase() === me.toLowerCase()
  const can = item ? item.actions : pr && me ? canDo(pr, me) : []
  const changed = files ?? details?.files ?? []
  const title = pr?.title ?? item?.title
  const body = pr?.body || item?.body

  /** It's done on GitHub. Tell the server too, so everyone's inbox knows right away. It finds out by itself later if this fails. */
  const finish = async (action: InboxAction, said: string, text?: string) => {
    if (item) await window.api.server.ask('decide', item.id, { action, ...(text && { text }) })
    onDecided(said)
    serverChanged()
    workChanged()
  }

  const review = async (action: 'approve' | 'send_back', text: string) => {
    setWorking(true)
    logCrumb(`${action === 'approve' ? 'approved' : 'sent back'} review #${number}`)
    const r = await window.api.git.reviewPR(folder, number, action === 'approve' ? 'approve' : 'request-changes', text)
    if (r.ok) await finish(action, action === 'approve' ? `Approved “${title}”.` : `Sent “${title}” back to ${author?.name ?? 'the author'}.`, text)
    else showToast(`Couldn’t send your review. ${r.error ?? ''}`)
    setWorking(false)
  }

  const edit = async () => {
    if (!pr) return
    const r = await openVersion({ id: place.id, folderPath: folder }, pr.headRefName)
    if (r.ok) void navigate(`/system/${place.id}`)
    else showToast(`Couldn’t open the draft. ${r.error ?? ''}`)
  }

  const live = useRef(false)
  const alsoApproves = can.includes('approve') && !mine
  const publish = async (): Promise<{ ok: boolean; error?: string }> => {
    logCrumb(`published review #${number}`)
    if (alsoApproves) {
      const approved = await window.api.git.reviewPR(folder, number, 'approve', '')
      if (!approved.ok) return approved
    }
    const r = await window.api.git.mergePR(folder, number)
    live.current = r.ok
    if (r.ok && pr) {
      removeDraft(place.id, pr.headRefName)
      await window.api.git.deleteBranch(folder, pr.headRefName).catch(() => {})
    }
    return r
  }
  const published = async (seeIt: boolean) => {
    setPublishing(false)
    await finish('publish', `Published “${title}”.`)
    if (!seeIt) return
    await openVersion({ id: place.id, folderPath: folder }, 'main')
    void navigate(`/system/${place.id}`)
  }

  if (read === 'loading' && !item) return <section className="card"><p className="card-empty" role="status">Loading…</p></section>
  if (!title) return (
    <section className="card">
      <p className="card-empty">{read === 'offline' ? 'Atlas couldn’t read this draft. Check your connection and open it again.' : 'This draft isn’t waiting for a review anymore. It was published, or whoever wrote it took it back.'}</p>
    </section>
  )

  const over = read === 'read' && !pr
  const waiting = pr?.requestedReviewers ?? []
  return (
    <>
      <section className="card detail" aria-label={title}>
        <DetailHead type="review_draft" title={title} when={pr ? `Draft, sent ${ago(pr.createdAt)}` : item ? `Draft, sent ${ago(item.createdAt)}` : ''} dueAt={item?.status === 'open' ? item.dueAt : null} item={item}>
          <div className="detail-from">
            <span>{place.name}</span>
            {author && <span className="with-shape"><PersonShape name={author.name || author.login} size={18} />{mine ? 'Your draft' : author.name || author.login}</span>}
          </div>
        </DetailHead>
        {item && <Decided item={item} />}
        {over && <GitHubLink url={details?.url} />}
        {over && item?.status === 'open' && <p className="card-empty">This draft was published or taken back a moment ago.</p>}
        {!over && (
          <div className="actions">
            {can.includes('publish') && <Button variant="primary" disabled={!online || working || !pr || unready} onClick={() => setPublishing(true)}>{alsoApproves ? 'Approve and publish' : 'Publish'}</Button>}
            {can.includes('approve') && !mine && <Button variant={can.includes('publish') ? 'secondary' : 'primary'} disabled={!online || working || !pr} onClick={() => void review('approve', '')}>Approve</Button>}
            {can.includes('send_back') && !mine && <Button disabled={working || !pr} onClick={() => setNote(n => n ?? '')}>Ask for changes</Button>}
            <Button disabled={!pr} onClick={() => void edit()}>{mine ? 'Make edits' : 'Open in the editor'}</Button>
            <GitHubLink url={pr?.url || details?.url} />
          </div>
        )}
        {note !== null && !over && (
          <div className="note">
            <label htmlFor="draft-note">What should change?</label>
            <textarea id="draft-note" className="input" rows={3} autoFocus value={note} onChange={e => setNote(e.target.value)} />
            <div className="actions">
              <Button variant="primary" disabled={!note.trim() || !online || working} onClick={() => void review('send_back', note.trim())}>{working ? 'Sending…' : 'Send it back'}</Button>
              <Button variant="ghost" onClick={() => setNote(null)}>Cancel</Button>
            </div>
          </div>
        )}
        {body && <div className="callout"><h2>Why it exists</h2><Markdown text={body} /></div>}
        {(details?.approvals.length || pr) && (
          <div className="callout">
            <h2>Who decides</h2>
            {details?.approvals.length
              ? details.approvals.map(a => (
                <div key={a.about} className="decides">
                  <span>{a.ask ? <><b>{a.ask.login.toLowerCase() === me.toLowerCase() ? 'You' : a.ask.name}</b> for {a.about}</> : <>{a.about}</>}{a.why && <small>{a.why}</small>}</span>
                  <Pill tone={a.approved ? 'good' : 'neutral'}>{a.approved ? 'Approved' : 'Waiting'}</Pill>
                </div>
              ))
              : pr!.reviewDetails?.length
                ? pr!.reviewDetails.map(r => (
                  <div key={r.name} className="decides"><span><b>{r.name}</b></span><Pill tone={r.status === 'approved' ? 'good' : r.status === 'pending' ? 'neutral' : 'warning'}>{r.status === 'approved' ? 'Approved' : r.status === 'pending' ? 'Waiting' : 'Asked for changes'}</Pill></div>
                ))
                : <p>{waiting.length ? waiting.map(w => `@${w}`).join(', ') : 'Nobody was asked yet.'}</p>}
            <small>Nothing is live until it’s published.</small>
          </div>
        )}
      </section>

      {pr && (
        <Card title="Checks">
          {!check ? <p className="card-empty" role="status">Looking over the draft…</p>
            : 'error' in check ? <p className="card-empty" role="alert">{check.error}</p>
            : <CheckList checks={check.checks} found={check.found} read={claude} />}
          {unready && <p className="unready">It can’t be published until that’s fixed. Ask for changes, or open it in the editor and fix it there.</p>}
        </Card>
      )}

      {changed.length > 0 && (
        <Card title={`What changes · ${count(changed.length, 'file')}`}>
          {changed.map(path => <ChangedFile key={path} folder={folder} number={number} path={path} />)}
        </Card>
      )}

      {feedback?.body && (
        <Card title="Conversation">
          <div className="said">
            <PersonShape name={feedback.authorName} size={26} />
            <span><b>{feedback.authorName}</b> {feedback.state === 'APPROVED' ? 'approved it' : feedback.state === 'CHANGES_REQUESTED' ? 'asked for changes' : 'commented'}<p>{feedback.body}</p></span>
          </div>
        </Card>
      )}

      <PublishConfirmModal
        isOpen={publishing}
        itemName={title}
        withoutApproval={mine && !!pr && pr.reviewState !== 'approved'}
        reviews={pr?.reviewDetails}
        onConfirm={publish}
        onSeeItLive={() => void published(true)}
        onClose={() => { if (live.current) void published(false); else setPublishing(false) }}
      />
    </>
  )
}

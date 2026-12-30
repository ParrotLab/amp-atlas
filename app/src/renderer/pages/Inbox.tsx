import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { InboxQuery } from '../../shared/api/calls'
import type { InboxItem, InboxType } from '../../shared/api/types'
import Button from '../components/Button'
import Select from '../components/Select'
import { useToast } from '../components/Toast'
import { useEverySystem } from '../hooks/useEverySystem'
import { useMarkRead } from '../inbox/useMarkRead'
import { useOnline } from '../hooks/useOnline'
import { usePlaces, type Places } from '../hooks/usePlaces'
import { serverChanged, usePages, useServer } from '../hooks/useServer'
import { useWork } from '../hooks/useWork'
import DraftReview from '../inbox/DraftReview'
import InboxTabs from '../inbox/InboxTabs'
import ItemDetail from '../inbox/ItemDetail'
import { endOf, KINDS, QUICK, type Entry } from '../inbox/kinds'
import { Filters, Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { MayBeOld, NoAnswerYet } from '../ui/ServerState'
import { agoShort, due } from '../utils/clock'
import { count } from '../utils/when'
import { placeOf, type WorkItem } from '../utils/workItems'

type Group = InboxQuery['group']
const TYPES = (Object.keys(KINDS) as InboxType[]).filter(t => t !== 'notice')
const NOTHING: Record<Group, string> = {
  'needs-me': 'You’re all caught up.',
  fyi: 'Nothing new to read.',
  done: 'What you decide and read shows up here.',
}

const fromServer = (places: Places) => (i: InboxItem): Entry => ({
  id: i.id, type: i.type, title: i.title, system: i.system, at: i.createdAt, dueAt: i.status === 'open' ? i.dueAt : null, ended: endOf(i), read: i.read,
  from: [places.name(i.system, i.subSystem), i.from.kind === 'agent' ? places.agent(i.system, i.from.id).name : i.from.kind === 'person' && i.from.name].filter(Boolean).join(' · '),
})

/** A draft Atlas found on GitHub by itself, for companies without a server. */
const draftId = (i: WorkItem): string => `draft:${i.system.id}:${i.number}`
const fromDraft = (i: WorkItem): Entry => ({
  id: draftId(i), type: 'review_draft', title: i.title, system: i.system.companyId, at: i.changedAt ?? '', dueAt: null, ended: null,
  from: [placeOf(i.system, i.subSystems), i.state === 'changes' ? 'changes asked' : i.state === 'ready' ? 'ready to publish' : i.by].join(' · '),
})

function Row({ entry, open, onOpen }: { entry: Entry; open: boolean; onOpen: () => void }) {
  const kind = KINDS[entry.type]
  const row = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (open) row.current?.scrollIntoView({ block: 'nearest' }) }, [open])
  const deadline = entry.dueAt ? due(entry.dueAt) : null
  return (
    <button ref={row} type="button" className={`inbox-row${open ? ' open' : ''}${entry.read ? ' read' : ''}`} aria-current={open || undefined} onClick={onOpen}>
      <span className={`inbox-icon tone-${kind.tone}`}>{kind.icon}</span>
      <span className="inbox-row-text">
        <b>{entry.read === false && <i className="unread" role="img" aria-label="Unread" />}{entry.title}</b>
        <small>{entry.from}</small>
        <span className="inbox-pills"><Pill tone={kind.tone}>{kind.label}</Pill>{entry.ended && <Pill tone={entry.ended.tone}>{entry.ended.label}</Pill>}{deadline?.late && <Pill tone="warning">{deadline.text}</Pill>}</span>
      </span>
      {entry.at && <time dateTime={entry.at}>{agoShort(entry.at)}</time>}
    </button>
  )
}

/** Everything waiting on this person, from people and agents, with what they need to decide it. */
export default function Inbox() {
  const { itemId } = useParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const online = useOnline()
  const markRead = useMarkRead()
  const places = usePlaces()
  const [group, setGroup] = useState<Group>('needs-me')
  const [type, setType] = useState('')
  const [system, setSystem] = useState('')

  const counts = useServer('inboxCount', [], 30_000)
  const list = usePages('inbox', { group, ...(type && group !== 'fyi' && { type: type as InboxType }), ...(system && { system }) }, 30_000)
  // Without a server, Atlas can still find the drafts that wait on someone.
  const alone = !list.value && !!list.failure
  const whole = useEverySystem(alone)
  const work = useWork(alone ? whole : null)
  const drafts = useMemo(() => work?.items.filter(i => i.needsMe && i.number !== undefined) ?? [], [work])
  const reading = alone && group === 'needs-me' && !work

  const entries: Entry[] = alone
    ? group === 'needs-me' ? drafts.map(fromDraft).filter(e => (!system || e.system === system) && (!type || type === 'review_draft')) : []
    : list.value?.map(fromServer(places)) ?? []
  const openId = itemId ?? entries[0]?.id
  const draft = drafts.find(i => draftId(i) === openId)

  const open = (id: string | undefined, replace = false) => void navigate(id ? `/inbox/${encodeURIComponent(id)}` : '/inbox', { replace })
  /** Go on to whatever is next to this one, because it's about to leave the list. */
  const decided = (said: string) => {
    showToast(said)
    const at = entries.findIndex(e => e.id === openId)
    open((entries[at + 1] ?? entries[at - 1])?.id, true)
  }

  const quick = async (entry: Entry) => {
    const action = QUICK[entry.type]
    if (!action || group === 'done') { if (group !== 'done') showToast('This one needs a decision, so it can’t just be marked done.'); return }
    const r = await window.api.server.ask('decide', entry.id, { action })
    if (r.ok) decided(action === 'mark_read' || action === 'done' ? 'Marked as done.' : 'Closed it.')
    else showToast(r.error)
    serverChanged()
  }

  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  useEffect(() => {
    keys.current = e => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]')
      if (typing || e.metaKey || e.ctrlKey || e.altKey || e.repeat && e.key === 'e' || document.querySelector('.modal-overlay')) return
      const at = entries.findIndex(x => x.id === openId)
      if (e.key === 'j' || e.key === 'k') {
        const next = entries[e.key === 'j' ? at + 1 : Math.max(0, at - 1)]
        if (next) open(next.id, true)
      } else if (e.key === 'u' && entries[at]?.read !== undefined) void markRead(entries[at].id, !entries[at].read)
      else if (e.key === 'e' && entries[at]) void quick(entries[at])
      else return
      e.preventDefault()
    }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const [clearing, setClearing] = useState(false)
  const readAll = async () => {
    setClearing(true)
    let done = 0
    let error = ''
    // They leave the list as they're read, so the first page is always the next ones.
    while (!error) {
      const page = await window.api.server.ask('inbox', { group: 'fyi', limit: 100 })
      if (!page.ok) { error = page.error; break }
      if (!page.value.items.length) break
      for (const item of page.value.items) {
        const r = await window.api.server.ask('decide', item.id, { action: 'mark_read' })
        if (!r.ok) { error = r.error; break }
        done++
      }
    }
    setClearing(false)
    showToast(error || (done ? `Marked ${count(done, 'update')} as done.` : 'There was nothing new.'))
    if (group === 'fyi') open(undefined, true)
    serverChanged()
  }

  const needs = counts.value?.needsMe ?? (alone && work ? drafts.length : 0)
  const fyi = counts.value?.fyi ?? 0
  return (
    <Page>
      <PageHeader
        title="Inbox"
        subtitle="Everything waiting on you, across all systems."
        actions={<><span className="key-hint" aria-hidden="true"><kbd>j</kbd> / <kbd>k</kbd> to move · <kbd>e</kbd> for done{entries.some(e => e.read !== undefined) && <> · <kbd>u</kbd> for unread</>}</span>{fyi > 0 && <Button disabled={clearing} onClick={() => void readAll()}>{clearing ? 'Marking…' : 'Mark all FYI done'}</Button>}</>}
      />
      <InboxTabs />
      <MayBeOld of={list} />
      {alone && list.failure!.reason !== 'not_connected' && <NoAnswerYet of={list} />}
      <div className="inbox-columns">
        <section className="card flush inbox-list" aria-label="Inbox list">
          <div className="inbox-tools">
            <Filters
              label="Show" value={group}
              onChange={g => { setGroup(g); open(undefined, true) }}
              options={[{ value: 'needs-me', label: <>Needs me{needs > 0 && <b> {needs}</b>}</> }, { value: 'fyi', label: <>FYI{fyi > 0 && ` ${fyi}`}</> }, { value: 'done', label: 'Done' }]}
            />
            <div className="inbox-selects">
              {group !== 'fyi' && <Select label="Type" placeholder="All types" value={type} options={TYPES} labels={Object.fromEntries(TYPES.map(t => [t, KINDS[t].label]))} onChange={t => { setType(t); open(undefined, true) }} />}
              {places.systems.length > 1 && <Select label="System" placeholder="All systems" value={system} options={places.systems.map(s => s.id)} labels={Object.fromEntries(places.systems.map(s => [s.id, s.name]))} onChange={s => { setSystem(s); open(undefined, true) }} />}
            </div>
          </div>
          {entries.map(e => <Row key={e.id} entry={e} open={e.id === openId} onOpen={() => open(e.id)} />)}
          {!entries.length && (
            <p className="card-empty">
              {(!list.value && !alone) || reading ? online ? 'Loading…' : 'You’re offline. Your inbox comes back when you reconnect.'
                : alone && group !== 'needs-me' ? 'This fills up once Atlas is connected to your company’s server.'
                : type || system ? 'Nothing here with these filters.' : NOTHING[group]}
            </p>
          )}
          {!alone && list.more && <button type="button" className="show-more" onClick={list.more}>Show more</button>}
          {alone && group === 'needs-me' && !reading && list.failure!.reason === 'not_connected' && <p className="inbox-foot">Only drafts for now. Questions and approvals from agents join them once Atlas is connected to your company’s server.</p>}
        </section>
        <div className="page-column">
          {draft ? <DraftReview key={openId} place={draft.system} number={draft.number!} onDecided={decided} />
            : openId && !openId.startsWith('draft:') && !alone ? <ItemDetail key={openId} id={openId} opened={!!itemId} onDecided={decided} onStarted={said => { showToast(said); open(openId, true) }} />
            : entries.length > 0 && <section className="card"><p className="card-empty">Choose something on the left.</p></section>}
        </div>
      </div>
    </Page>
  )
}

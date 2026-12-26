import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { daysSince } from '../../shared/work/work'
import { nameOf, useEverySystem } from '../hooks/useEverySystem'
import { useWork } from '../hooks/useWork'
import NewDraftButton from '../system/NewDraftButton'
import { useOpenWork } from '../system/useOpenWork'
import { ProjectPill } from '../system/WorkRow'
import Card, { Filters, Page } from '../ui/Card'
import DataTable from '../ui/DataTable'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { PersonShape, WorkShape } from '../ui/Shapes'
import { stopWaiting, useCloudWork } from '../utils/cloudWork'
import { projectLink } from '../utils/links'
import { getSystem } from '../utils/systemStore'
import { count, when } from '../utils/when'
import { placeOf, type PublishedItem, type WorkItem } from '../utils/workItems'
import './Work.css'

const MOST = 5
type Whose = 'all' | 'mine'

/** A stalled draft is only in “Stalled”, so the same work is never on the board twice. */
const COLUMNS: { name: string; color: string; none: string; holds: (i: WorkItem) => boolean }[] = [
  { name: 'Draft', color: '#8C8375', none: 'No drafts.', holds: i => !i.stalledFor && (i.state === 'draft' || i.state === 'changes') },
  { name: 'In review', color: 'var(--at-violet)', none: 'Nothing in review.', holds: i => !i.stalledFor && i.state === 'review' },
  { name: 'Ready to publish', color: 'var(--at-good)', none: 'Nothing is approved and waiting.', holds: i => !i.stalledFor && i.state === 'ready' },
  { name: 'Stalled', color: 'var(--at-watch)', none: 'Nothing has stalled.', holds: i => !!i.stalledFor },
]

function Column<T extends { key: string }>({ name, color, none, items, card }: { name: string; color: string; none: string; items: T[]; card: (item: T) => ReactNode }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, MOST)
  return (
    <section className="board-column" aria-label={name}>
      <h2><i style={{ background: color }} />{name}<small>{items.length}</small></h2>
      {items.length === 0 && <p className="board-none">{none}</p>}
      <ul>{shown.map(i => <li key={i.key}>{card(i)}</li>)}</ul>
      {items.length > shown.length && <button type="button" className="quiet-link" onClick={() => setAll(true)}>{items.length - shown.length} more</button>}
    </section>
  )
}

function WorkCard({ item }: { item: WorkItem }) {
  const open = useOpenWork()
  return (
    <button type="button" className="board-card" onClick={() => void open(item)}>
      <b>{item.title}</b>
      <small>{placeOf(item.system, item.subSystems)} · {count(item.files, 'file')}</small>
      <span className="board-foot">
        <PersonShape name={item.by} size={20} />
        <span>{item.by}</span>
        {item.stalledFor ? <Pill tone="warning">{count(item.stalledFor, 'day')}</Pill>
          : item.state === 'changes' ? <Pill tone="warning">Changes asked</Pill>
          : item.waitingOn.length > 0 && <Pill tone="brand">{item.waitingOn.join(', ')}</Pill>}
      </span>
    </button>
  )
}

const PublishedCard = ({ item }: { item: PublishedItem }) => (
  <div className="board-card">
    <b>{item.title}</b>
    <small>{placeOf(item.system, item.subSystems)}</small>
    <span className="board-foot"><PersonShape name={item.by} size={20} /><span>{item.by}</span>{when(item.at)}</span>
  </div>
)

/** Every draft, review and project in the systems this person can see. */
export default function Work() {
  const whole = useEverySystem()
  const work = useWork(whole)
  const navigate = useNavigate()
  const [whose, setWhose] = useState<Whose>('all')
  const asked = useCloudWork().filter(w => !w.branch)
  const items = work?.items.filter(i => whose === 'all' || i.mine) ?? []
  const published = work?.published.filter(p => daysSince(p.at) < 7) ?? []

  return (
    <Page>
      <PageHeader
        title="Work"
        subtitle="Your drafts, everyone’s reviews, and the projects in your systems."
        actions={
          <>
            <Filters label="Whose work" value={whose} onChange={setWhose} options={[{ value: 'all', label: 'All' }, { value: 'mine', label: 'Mine' }]} />
            <NewDraftButton systems={whole?.systems ?? []} />
          </>
        }
      />
      {work?.offline && <p className="work-note" role="status">Atlas couldn’t reach GitHub for every system, so some reviews may be missing.</p>}
      {asked.length > 0 && (
        <Card title="Claude is working on these">
          <ul className="work-asked">
            {asked.map(w => (
              <li key={w.id}>
                <b>{w.title}</b>
                <small>{getSystem(w.systemId)?.name} · asked {when(w.startedAt)}</small>
                <button type="button" className="quiet-link" onClick={() => stopWaiting(w.id)}>Stop waiting</button>
              </li>
            ))}
          </ul>
          <small className="work-asked-note">You asked for these in the cloud. Each one shows up here as your draft once Claude saves its work.</small>
        </Card>
      )}
      {!work ? <p className="card-empty" role="status">Loading…</p> : (
        <>
          <div className="board">
            {COLUMNS.map(({ holds, ...c }) => <Column key={c.name} {...c} items={items.filter(holds)} card={i => <WorkCard item={i} />} />)}
            <Column name="Published this week" color="#C6BDB0" none="Nothing published this week." items={published} card={p => <PublishedCard item={p} />} />
          </div>
          <Card title="Projects" flush action={<small>From each system’s work folder. {count(whole!.stalledAfterDays, 'day')} without a change counts as stalled.</small>}>
            <DataTable
              label="Projects" rows={work.projects} rowKey={p => p.key} empty="No projects yet."
              onOpen={p => void navigate(projectLink(p.system.id, p.path))}
              columns={[
                { key: 'name', header: 'Project', cell: p => <span className="name-cell"><WorkShape size={12} />{p.name}</span> },
                { key: 'where', header: 'Where', cell: p => placeOf(p.system, p.subSystem ? [p.subSystem] : []) },
                { key: 'owner', header: 'Owner', cell: p => p.owner ? nameOf(whole!.people, p.owner) : '—' },
                { key: 'drafts', header: 'Drafts', cell: p => p.drafts },
                { key: 'changed', header: 'Last change', cell: p => p.changedAt ? when(p.changedAt) : '—' },
                { key: 'status', header: 'Status', cell: p => <ProjectPill project={p} /> },
              ]}
            />
          </Card>
        </>
      )}
    </Page>
  )
}

import { useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { daysSince } from '../../shared/work/work'
import Button from '../components/Button'
import { nameOf, useEverySystem } from '../hooks/useEverySystem'
import { useWork } from '../hooks/useWork'
import Frame, { Pick } from '../operations/Frame'
import NewPlan from '../planning/NewPlan'
import { usePlanning } from '../planning/usePlanning'
import NewDraftButton from '../system/NewDraftButton'
import { useOpenWork } from '../system/useOpenWork'
import { ProjectPill } from '../system/WorkRow'
import { Filters } from '../ui/Card'
import DataTable from '../ui/DataTable'
import Pill from '../ui/Pill'
import { PersonShape, WorkShape } from '../ui/Shapes'
import { projectLink } from '../utils/links'
import { count, when } from '../utils/when'
import { placeOf, type ProjectItem, type PublishedItem, type WorkItem } from '../utils/workItems'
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

type Shown = 'active' | 'planned' | 'done' | 'all'
const SHOWN: Record<Shown, (p: ProjectItem) => boolean> = {
  active: p => p.state !== 'planned' && p.state !== 'done', planned: p => p.state === 'planned', done: p => p.state === 'done', all: () => true,
}

/** Every draft, where it is on its way to being published, and what just was. */
function Drafts() {
  const whole = useEverySystem()
  const work = useWork(whole)
  const [whose, setWhose] = useState<Whose>('all')
  const items = work?.items.filter(i => whose === 'all' || i.mine) ?? []
  const published = work?.published.filter(p => daysSince(p.at) < 7) ?? []

  return (
    <Frame actions={
      <>
        <Filters label="Whose work" value={whose} onChange={setWhose} options={[{ value: 'all', label: 'All' }, { value: 'mine', label: 'Mine' }]} />
        <NewDraftButton systems={whole?.systems ?? []} />
      </>
    }>
      {work?.offline && <p className="work-note" role="status">Atlas couldn’t reach GitHub for every system, so some reviews may be missing.</p>}
      {!work ? <p className="card-empty" role="status">Loading…</p> : (
        <div className="board">
          {COLUMNS.map(({ holds, ...c }) => <Column key={c.name} {...c} items={items.filter(holds)} card={i => <WorkCard item={i} />} />)}
          <Column name="Published this week" color="#C6BDB0" none="Nothing published this week." items={published} card={p => <PublishedCard item={p} />} />
        </div>
      )}
    </Frame>
  )
}

/** The projects in every system. The ones still going come first, because the finished ones only pile up. */
function Projects() {
  const { whole, work, plans } = usePlanning()
  const navigate = useNavigate()
  const [shown, setShown] = useState<Shown>('active')
  const [system, setSystem] = useState('')
  const [adding, setAdding] = useState(false)
  const inSystem = work?.projects.filter(p => !system || p.system.id === system) ?? []
  const label = (which: Shown, name: string) => ({ value: which, label: `${name} ${inSystem.filter(SHOWN[which]).length}` })

  return (
    <Frame actions={!!whole?.systems.length && plans && <Button variant="primary" onClick={() => setAdding(true)}>New project</Button>}>
      {!whole || !work ? <p className="card-empty" role="status">Loading…</p> : (
        <>
          <div className="ops-filters">
            <Filters label="Which projects" value={shown} onChange={setShown} options={[label('active', 'Active'), label('planned', 'Planned'), label('done', 'Done'), label('all', 'All')]} />
            {whole.systems.length > 1 && <Pick label="System" all="All systems" value={system} options={whole.systems.map(s => [s.id, s.name])} onChange={setSystem} />}
          </div>
          <div className="ops-table">
            <DataTable
              label="Projects" rows={inSystem.filter(SHOWN[shown])} rowKey={p => p.key} empty={inSystem.length ? 'No projects like that.' : 'No projects yet.'}
              onOpen={p => void navigate(projectLink(p.system.id, p.path))}
              columns={[
                { key: 'name', header: 'Project', cell: p => <span className="name-cell"><WorkShape size={12} />{p.name}</span> },
                { key: 'where', header: 'Where', cell: p => placeOf(p.system, p.subSystem ? [p.subSystem] : []) },
                { key: 'owner', header: 'Owner', cell: p => p.owner ? nameOf(whole.people, p.owner) : '—' },
                { key: 'drafts', header: 'Drafts', cell: p => p.drafts },
                { key: 'changed', header: 'Last change', cell: p => p.changedAt ? when(p.changedAt) : '—' },
                { key: 'status', header: 'Status', cell: p => <ProjectPill project={p} /> },
              ]}
            />
          </div>
          <p className="ops-note">Read from the published project files in each system’s work folder. Checked again whenever you come back to Atlas. {count(whole.stalledAfterDays, 'day')} without a change counts as stalled.</p>
        </>
      )}
      {adding && whole && plans && <NewPlan kind="project" systems={whole.systems} plans={plans} onClose={() => setAdding(false)} />}
    </Frame>
  )
}

/** What people are making. What the agents are doing has its own tabs beside these, in Operations. */
export default function Work() {
  const { tab } = useParams()
  if (tab === 'projects') return <Projects />
  return tab ? <Navigate to="/work" replace /> : <Drafts />
}

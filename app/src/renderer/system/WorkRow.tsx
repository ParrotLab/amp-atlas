import { Link } from 'react-router-dom'
import { useOpenWork } from './useOpenWork'
import Pill, { type PillTone } from '../ui/Pill'
import { WorkShape } from '../ui/Shapes'
import { placeOf, STATE_LABEL, type ProjectItem, type WorkItem, type WorkState } from '../utils/workItems'
import { projectLink } from '../utils/links'
import { count, when } from '../utils/when'

const TONE: Record<WorkState, PillTone> = { draft: 'neutral', review: 'brand', changes: 'warning', ready: 'good' }

export const StatePill = ({ item }: { item: WorkItem }) => (
  <Pill tone={TONE[item.state]}>{item.state === 'review' && item.waitingOn.length ? `In review · ${item.waitingOn.join(', ')}` : STATE_LABEL[item.state]}</Pill>
)

const PROJECT_STATE = { paused: 'Paused', done: 'Done', planned: 'Planned' } as const
export const ProjectPill = ({ project }: { project: ProjectItem }) => project.stalledFor
  ? <Pill tone="warning">No change in {count(project.stalledFor, 'day')}</Pill>
  : <Pill tone={project.state === 'done' ? 'good' : project.state ? 'neutral' : 'brand'}>{project.state ? PROJECT_STATE[project.state] : 'In progress'}</Pill>

/** One draft or review, in a list. Choosing it opens the draft, or the review when it's someone else's. */
export function WorkRow({ item, place = true }: { item: WorkItem; place?: boolean }) {
  const open = useOpenWork()
  const detail = [
    place && placeOf(item.system, item.subSystems),
    !item.mine && item.by,
    item.files ? count(item.files, 'file') : 'nothing changed yet',
    item.changedAt && `changed ${when(item.changedAt)}`,
  ].filter(Boolean).join(' · ')
  return (
    <button type="button" className="row" onClick={() => void open(item)}>
      <WorkShape stalled={!!item.stalledFor} />
      <span className="row-text"><b>{item.title}</b><small>{detail}</small></span>
      {item.stalledFor && <Pill tone="bad">Stalled {count(item.stalledFor, 'day')}</Pill>}
      <StatePill item={item} />
    </button>
  )
}

export const ProjectRow = ({ project }: { project: ProjectItem }) => (
  <Link className="row" to={projectLink(project.system.id, project.path)}>
    <WorkShape />
    <span className="row-text"><b>{project.name}</b><small>{[project.drafts > 0 && count(project.drafts, 'open draft'), project.owner, project.changedAt && `changed ${when(project.changedAt)}`].filter(Boolean).join(' · ')}</small></span>
    <ProjectPill project={project} />
  </Link>
)

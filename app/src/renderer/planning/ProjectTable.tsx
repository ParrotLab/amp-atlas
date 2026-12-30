import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { partOf } from '../../shared/planning/planning'
import type { WholeCompany } from '../hooks/useEverySystem'
import Pill from '../ui/Pill'
import { projectLink } from '../utils/links'
import { concern, nameIn, projectStatus, shortDate, summaryOf, type AllPlans, type ProjectPlan } from './planItems'
import { OwnerShapes, PlaceShapes } from './PlanParts'

export const StatusPill = ({ project }: { project: ProjectPlan }) => {
  const status = projectStatus(project)
  const worry = concern(project)
  return <span className="plan-status"><Pill tone={status.tone}>{status.label}</Pill>{worry && <Pill tone={worry.tone}>{worry.label}</Pill>}</span>
}

/** How far a number is, with a mark where the target is. */
export const Bar = ({ at, goal, done }: { at: number; goal?: number; done?: boolean }) => (
  <span className={`plan-bar${done ? ' done' : ''}`} aria-hidden="true"><i style={{ width: `${at}%` }} />{goal !== undefined && !done && <b style={{ left: `${goal}%` }} />}</span>
)

type Column = 'status' | 'system' | 'breakthrough' | 'starts' | 'ends' | 'owner'
const NAMES: Record<Column, string> = { status: 'Status', system: 'System', breakthrough: 'Breakthrough', starts: 'Start', ends: 'End', owner: 'Owner' }

/** Projects under each other. With a heading, each one also says what it is, or its latest update. */
export default function ProjectTable({ projects, plans, whole, columns, heading }: { projects: ProjectPlan[]; plans: AllPlans; whole: WholeCompany; columns: Column[]; heading?: ReactNode }) {
  const cell = (p: ProjectPlan, column: Column): ReactNode => {
    if (column === 'status') return <StatusPill project={p} />
    if (column === 'system') return p.places.length === 1 ? <span className="plan-named"><PlaceShapes places={p.places} size={24} />{p.places[0].name}</span> : p.places.length ? 'Across systems' : 'Whole company'
    if (column === 'breakthrough') return plans.breakthroughs.find(b => partOf(p, b))?.title ?? p.breakthrough ?? <span className="plan-none">None yet</span>
    if (column === 'starts') return p.started ? shortDate(p.started) : <span className="plan-none">Not set</span>
    if (column === 'ends') return p.ends ? shortDate(p.ends) : <span className="plan-none">No end date</span>
    return <OwnerShapes owners={p.owners.map(o => nameIn(whole, o))} />
  }
  return (
    <table className="plan-table">
      <thead><tr><th scope="col">{heading ?? 'Project'}</th>{columns.map(c => <th key={c} scope="col" className={`col-${c}`}>{NAMES[c]}</th>)}</tr></thead>
      <tbody>
        {projects.map(p => (
          <tr key={p.key}>
            <td><Link to={projectLink(p.system.id, p.path)}>{p.title}</Link>{heading && <small>{p.description || summaryOf(p.latest) || 'No description yet.'}</small>}</td>
            {columns.map(c => <td key={c}>{cell(p, c)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

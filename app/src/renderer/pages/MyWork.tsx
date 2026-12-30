import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { isLate, taskKeys, type PlanTask } from '../../shared/planning/tasks'
import { useProfile } from '../hooks/useProfile'
import InboxTabs from '../inbox/InboxTabs'
import { ownedBy, shortDate, statusOf, today, type ProjectPlan } from '../planning/planItems'
import ProjectTable from '../planning/ProjectTable'
import { sortTasks } from '../planning/Tasks'
import { usePlanning } from '../planning/usePlanning'
import NewDraftButton from '../system/NewDraftButton'
import { WorkRow } from '../system/WorkRow'
import Card, { Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { projectLink } from '../utils/links'

function TaskRow({ task: t, project }: { task: PlanTask; project: ProjectPlan }) {
  const status = statusOf(t.status)
  return (
    <Link className="row" to={`${projectLink(project.system.id, project.path, 'tasks')}&task=${encodeURIComponent(taskKeys(project.tasks)[project.tasks.indexOf(t)])}`}>
      <span className="row-text"><b>{t.title}</b><small>{project.title}{t.due && <> · {isLate(t, today()) ? <span className="plan-late">due {shortDate(t.due)}, late</span> : `due ${shortDate(t.due)}`}</>}</small></span>
      <Pill tone={status.tone}>{status.label}</Pill>
    </Link>
  )
}

const Some = ({ none, children }: { none: string; children: ReactNode[] }) => children.length ? <>{children}</> : <p className="card-empty">{none}</p>

/** Everything that's this person's: their tasks, their projects, and their drafts with where each one is. */
export default function MyWork() {
  const { whole, work, plans } = usePlanning()
  const { login } = useProfile()
  const ready = whole && work && plans
  const projects = ready ? plans.projects.filter(p => p.phase !== 'completed' && ownedBy(whole, p, login)) : []
  const tasks = ready ? plans.projects.filter(p => p.phase !== 'completed').flatMap(project => project.tasks
    .filter(t => t.status !== 'complete' && ownedBy(whole, t, login)).map(task => ({ task, project }))) : []
  const inOrder = sortTasks(tasks.map(t => t.task), 'due').map(task => tasks.find(t => t.task === task)!)
  const drafts = work?.items.filter(i => i.mine) ?? []
  const sent = drafts.filter(i => i.number !== undefined && i.state !== 'draft')
  const writing = drafts.filter(i => !sent.includes(i))

  return (
    <Page>
      <PageHeader title="Inbox" subtitle="Your tasks, projects and drafts, across all systems." actions={<NewDraftButton systems={whole?.systems ?? []} />} />
      <InboxTabs />
      {!ready ? <p className="card-empty" role="status">Loading…</p> : <>
        {work.offline && <p className="work-note" role="status">Atlas couldn’t reach GitHub for every system, so some reviews may be missing.</p>}
        <Card title={`Your projects${projects.length ? ` · ${projects.length}` : ''}`} action={<Link className="quiet-link" to="/planning">See all projects</Link>}>
          {projects.length ? <ProjectTable projects={projects} plans={plans} whole={whole} columns={['status', 'system', 'starts', 'ends']} /> : <p className="card-empty">No open projects have you as an owner.</p>}
        </Card>
        <div className="page-columns even">
          <Card title={`Your tasks${tasks.length ? ` · ${tasks.length}` : ''}`}>
            <Some none="No open tasks have you as an owner.">{inOrder.map(({ task, project }, i) => <TaskRow key={`${project.key} ${i}`} task={task} project={project} />)}</Some>
          </Card>
          <div className="page-column">
            <Card title={`Sent for review${sent.length ? ` · ${sent.length}` : ''}`}>
              <Some none="Nothing of yours is waiting to be published.">{sent.map(i => <WorkRow key={i.key} item={i} />)}</Some>
            </Card>
            <Card title={`Drafts you’re working on${writing.length ? ` · ${writing.length}` : ''}`}>
              <Some none="No drafts in progress.">{writing.map(i => <WorkRow key={i.key} item={i} />)}</Some>
            </Card>
          </div>
        </div>
      </>}
    </Page>
  )
}

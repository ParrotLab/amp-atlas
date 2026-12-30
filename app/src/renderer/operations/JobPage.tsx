import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import type { Job } from '../../shared/api/types'
import Button from '../components/Button'
import { useCompanyNow } from '../hooks/useCompany'
import { usePlaces } from '../hooks/usePlaces'
import { useServer } from '../hooks/useServer'
import Card, { Page } from '../ui/Card'
import Facts from '../ui/Facts'
import PageHeader, { Breadcrumbs } from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { MayBeOld, NoAnswerYet } from '../ui/ServerState'
import { AgentShape, PersonShape, PlaybookShape, SystemShape } from '../ui/Shapes'
import { clockDay, dayClock } from '../utils/clock'
import { fileLink, jobRunsLink, personLink } from '../utils/links'
import { agentState, money, startsWhen, STATUS } from '../utils/runWords'
import { count } from '../utils/when'
import { Stat } from './Frame'
import { AgentLink, PlaybookLink } from './PlaceLinks'
import RunTable from './RunTable'
import { JobSwitch, useJobActions } from './useJobActions'
import './Operations.css'

const SOON = 15_000

const nextRun = (job: Job): string => job.nextAt ? dayClock(job.nextAt) : job.paused ? 'Paused' : 'Not planned'
const saves = (job: Job): string | null => job.humanMinutesSaved == null ? null : `${job.humanMinutesSaved} min`

/** One job: when it runs, how it went, and everything its file says. */
export default function JobPage() {
  const { system = '', jobId = '' } = useParams()
  const navigate = useNavigate()
  const places = usePlaces()
  const actions = useJobActions()
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  const admin = role === 'admin'
  const sees = role !== 'user'
  const loaded = useServer(sees ? 'jobs' : null, [{ system }], SOON)
  const runs = useServer(sees ? 'runs' : null, [{ system, job: jobId, limit: 5 }], SOON)
  if (!sees) return <Navigate to="/" replace />

  const job = loaded.value?.find(j => j.id === jobId)
  const [inSystem, inSub] = places.parts(system, job && places.subSystemOf(system, job.playbooks))
  const crumbs = [
    { label: 'Work Log', to: '/work' }, { label: 'Jobs', to: '/operations/jobs' },
    { label: inSystem.name, to: inSystem.link ?? undefined },
    ...inSub ? [{ label: inSub.name, to: inSub.link ?? undefined }] : [],
    { label: job?.name ?? jobId },
  ]
  if (!job) return (
    <Page>
      <Breadcrumbs items={crumbs} />
      {loaded.value ? <Card title="This job isn’t here"><p className="card-empty">It may have been removed or renamed. <Link className="quiet-link" to="/operations/jobs">See all jobs</Link></p></Card> : <NoAnswerYet of={loaded} />}
    </Page>
  )

  const at = places.open(system)
  const link = (to: string | null, words: string) => to ? <Link className="quiet-link" to={to}>{words}</Link> : words
  const perHour = job.humanHourlyUsd != null && `at ${money(job.humanHourlyUsd)} an hour`
  return (
    <Page>
      <PageHeader
        crumbs={crumbs} title={job.name} subtitle={job.description}
        actions={<>
          {admin ? <JobSwitch job={job} actions={actions} words /> : <Pill tone={job.paused ? 'neutral' : 'good'}>{job.paused ? 'Paused' : 'On'}</Pill>}
          {at && <Button onClick={() => void navigate(fileLink(at.id, job.path))}>Change it</Button>}
          {admin && <Button variant="primary" disabled={!!job.problem || !!job.paused || actions.busy(job)} onClick={() => actions.start(job)}>Run now</Button>}
        </>}
      />
      <MayBeOld of={loaded} />
      {job.problem && <p className="run-error" role="note">Can’t run: {job.problem}</p>}
      <div className="stats three">
        <Stat name="Next run" value={nextRun(job)} note={job.paused ? `by ${job.paused.by.name}, ${clockDay(job.paused.at)}` : startsWhen(job.trigger)} />
        <Stat name="Last run" value={job.lastRun ? STATUS[job.lastRun.status].label : 'Not yet'} note={job.lastRun && <Link className="quiet-link" to={`/operations/runs/${job.lastRun.id}`}>{dayClock(job.lastRun.startedAt ?? job.lastRun.createdAt)}</Link>} />
        <Stat name="Each run saves" value={saves(job) ?? 'Not set'} note={saves(job) && perHour} />
      </div>
      <div className="page-columns">
        <div className="page-column">
          <Card title="Playbooks it runs">
            {job.playbooks.map(id => {
              const sub = places.parts(system, places.subSystemOf(system, [id])).at(1)
              return <div className="row" key={id}><PlaybookShape runBy="system" size={12} /><span className="row-text"><PlaybookLink places={places} system={system} id={id} className="quiet-link" /></span>{sub && <small className="ops-quiet">{sub.name}</small>}</div>
            })}
          </Card>
          <Card title="Runs" flush action={<Link className="quiet-link" to={jobRunsLink(system, job.id)}>See all runs</Link>}>
            {runs.value ? <div className="ops-table"><RunTable short runs={runs.value.items} places={places} empty="It hasn’t run yet." /></div> : <NoAnswerYet of={runs} />}
          </Card>
        </div>
        <div className="page-column">
          <Card title="Where it belongs">
            <Facts items={[
              ['System', <span className="name-cell">{at && <SystemShape size={20} color={places.color(system)} icon={at.icon} />}{link(inSystem.link, inSystem.name)}</span>],
              ['Sub-system', inSub && link(inSub.link, inSub.name)],
              ['Agent', <span className="name-cell"><AgentShape state={agentState(job.lastRun?.status)} size={13} /><AgentLink places={places} system={system} id={job.agent} className="quiet-link" /></span>],
              ['Owner', <span className="name-cell"><PersonShape name={job.owner.name} size={20} />{link(personLink(job.owner.login), job.owner.name)}</span>],
              ['Project', job.project],
            ]} />
          </Card>
          <Card title="Set up">
            <Facts items={[
              ['Starts', startsWhen(job.trigger)],
              ['Budget', admin && (job.budgetUsd ? `${money(job.budgetUsd)} a run, then it stops` : 'The company’s usual budget')],
              ['If it fails', job.retries ? `Tries ${count(job.retries, 'more time')}` : 'Doesn’t try again'],
              ['Saves', saves(job) && [`${saves(job)} a run`, perHour].filter(Boolean).join(', ')],
              ['File', link(at && fileLink(at.id, job.path), job.path)],
            ]} />
          </Card>
        </div>
      </div>
      {actions.dialog}
    </Page>
  )
}

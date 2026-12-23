import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Job } from '../../shared/api/types'
import { InfoIcon } from '../components/SystemIcons'
import { useCompanyNow } from '../hooks/useCompany'
import { usePlaces, type Places } from '../hooks/usePlaces'
import { useServer } from '../hooks/useServer'
import DataTable from '../ui/DataTable'
import Pill from '../ui/Pill'
import { MayBeOld, NoAnswerYet } from '../ui/ServerState'
import { SystemShape } from '../ui/Shapes'
import { ago, dayClock } from '../utils/clock'
import { jobLink } from '../utils/links'
import { startsWhen } from '../utils/runWords'
import { count } from '../utils/when'
import Frame, { Pick, PickSystem } from './Frame'
import { groupJobs, type GroupBy, type JobGroup, type JobSection } from './jobGroups'
import NewJobButton from './NewJobButton'
import { PlaceLinks } from './PlaceLinks'
import { StatusPill } from './Runs'
import { JobSwitch, useJobActions } from './useJobActions'

const GROUPS: [GroupBy, string][] = [['system', 'System'], ['next', 'Next run'], ['agent', 'Agent']]

interface GroupProps { group: JobGroup; by: GroupBy; places: Places; admin: boolean; actions: ReturnType<typeof useJobActions> }

function Group({ group, by, places, admin, actions }: GroupProps) {
  const navigate = useNavigate()
  const Title = by === 'system' ? 'h3' : 'h2'
  return (
    <section className="jobs-group" aria-label={group.name}>
      <div className="jobs-head">
        <Title>{group.link ? <Link to={group.link}>{group.name}</Link> : group.name}</Title>
        <small>{count(group.jobs.length, 'job')}</small>
        {group.link && <Link className="quiet-link" to={group.link}>Open {group.name}</Link>}
      </div>
      <div className="ops-table">
        <DataTable
          label={`${group.name} jobs`} rows={group.jobs} rowKey={j => `${j.system} ${j.id}`} empty="" onOpen={j => void navigate(jobLink(j.system, j.id))}
          columns={[
            {
              key: 'job', header: 'Job', width: '41%', cell: j => <>
                <Link className="job-name" to={jobLink(j.system, j.id)}>{j.name}</Link>
                {by !== 'system' && <small><PlaceLinks places={places} system={j.system} subSystem={places.subSystemOf(j.system, j.playbooks)} /></small>}
                {j.problem ? <small className="job-problem">Can’t run: {j.problem}</small> : j.description && <small className="job-about" title={j.description}>{j.description}</small>}
              </>,
            },
            { key: 'runs', header: 'Runs', width: '21%', cell: j => startsWhen(j.trigger) },
            { key: 'next', header: 'Next', width: '14%', cell: j => j.nextAt ? dayClock(j.nextAt) : <span className="ops-quiet">Not planned</span> },
            { key: 'last', header: 'Last run', width: '13%', cell: j => j.lastRun ? <Link className="job-last" to={`/operations/runs/${j.lastRun.id}`}><StatusPill status={j.lastRun.status} /><small>{ago(j.lastRun.createdAt)}</small></Link> : <span className="ops-quiet">Not yet</span> },
            { key: 'on', header: 'On', width: '11%', cell: j => admin ? <JobSwitch job={j} actions={actions} /> : <Pill tone={j.paused ? 'neutral' : 'good'}>{j.paused ? 'Paused' : 'On'}</Pill> },
          ]}
        />
      </div>
    </section>
  )
}

function SystemHead({ system, jobs, places }: { system: string; jobs: Job[]; places: Places }) {
  const [{ name, link }] = places.parts(system)
  const icon = places.open(system)?.icon
  const paused = jobs.filter(j => j.paused).length
  return (
    <div className="jobs-head">
      {icon && <SystemShape size={24} color={places.color(system)} icon={icon} />}
      <h2>{link ? <Link to={link}>{name}</Link> : name}</h2>
      <small>{count(jobs.length, 'job')}, {paused ? `${paused} paused` : 'all on'}</small>
    </div>
  )
}

/** Planned work: when it runs, how it went last time, and whether it's on. Each job opens its own page. */
export default function Jobs() {
  const admin = useCompanyNow()?.membership.person.role === 'admin'
  const places = usePlaces()
  const actions = useJobActions()
  const [system, setSystem] = useState('')
  const [owner, setOwner] = useState('')
  const [state, setState] = useState('')
  const [by, setBy] = useState<GroupBy>('system')
  const loaded = useServer('jobs', [system ? { system } : {}], 30_000)
  const all = loaded.value ?? []
  const owners = [...new Map(all.map(j => [j.owner.login, j.owner.name])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
  const jobs = all.filter(j => (!owner || j.owner.login === owner) && (!state || (state === 'paused') === !!j.paused))
  const jobsIn = (section: JobSection) => section.groups.flatMap(g => g.jobs)

  return (
    <Frame subtitle="A job is planned work: one agent, the playbooks it runs, when it runs, and who owns it." actions={<NewJobButton />}>
      {!loaded.value ? <NoAnswerYet of={loaded} /> : (
        <>
          <MayBeOld of={loaded} />
          <div className="ops-filters">
            <PickSystem places={places} value={system} onChange={setSystem} />
            <Pick label="Owner" all="All owners" value={owner} options={owners} onChange={setOwner} />
            <Pick label="On or paused" all="On and paused" value={state} options={[['on', 'On'], ['paused', 'Paused']]} onChange={setState} />
            <div className="group-by">
              Group by
              <div className="segments" role="group" aria-label="Group by">
                {GROUPS.map(([value, name]) => <button key={value} type="button" aria-pressed={by === value} onClick={() => setBy(value)}>{name}</button>)}
              </div>
            </div>
          </div>
          {jobs.length === 0 && <p className="card-empty">{all.length ? 'No jobs with these filters.' : 'No jobs yet. A new one starts as a draft.'}</p>}
          {groupJobs(jobs, by, places).map(section => (
            <div className="jobs-system" key={section.system ?? by}>
              {section.system && <SystemHead system={section.system} jobs={jobsIn(section)} places={places} />}
              {section.groups.map(g => <Group key={g.key} group={g} by={by} places={places} admin={admin} actions={actions} />)}
            </div>
          ))}
          <p className="ops-notice"><InfoIcon size={18} />{`Jobs live with each system’s playbooks. Changing one makes a draft, like any other change.${admin ? ' The on and off switch works right away, and only admins see it.' : ''}`}</p>
        </>
      )}
      {actions.dialog}
    </Frame>
  )
}

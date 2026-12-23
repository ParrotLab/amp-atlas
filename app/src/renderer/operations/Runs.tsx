import { Fragment, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { RunStatus, RunSummary, RunType } from '../../shared/api/types'
import { useCompanyNow } from '../hooks/useCompany'
import { usePlaces } from '../hooks/usePlaces'
import { usePages, useServer } from '../hooks/useServer'
import { MayBeOld, NoAnswerYet } from '../ui/ServerState'
import { daysAgo } from '../utils/clock'
import { isOver, STATUS, TYPE } from '../utils/runWords'
import Frame, { GroupBy, Pick, PickSystem } from './Frame'
import { groupRuns, type RunsBy } from './runGroups'
import { InProgress, NeedsYou } from './RunsNow'
import RunTable from './RunTable'

const SOON = 15_000
const MANY = 100
export const PERIODS: [string, string][] = [['0', 'Today'], ['6', 'Last 7 days'], ['29', 'Last 30 days'], ['89', 'Last 90 days']]
/** Midnight on the first day, so the same choice asks for the same thing all day. */
export const sinceOf = (period: string): string | undefined => period ? daysAgo(Number(period)).toISOString() : undefined

const GROUPS: [RunsBy, string][] = [['day', 'Day'], ['system', 'System'], ['job', 'Job']]

/** What needs this person and what's going on now. Whatever the period is, so nothing old is forgotten. */
function useNow(on: boolean, system: string) {
  const of = (status: RunStatus) => [{ status, limit: MANY, ...(system && { system }) }] as const
  const running = useServer(on ? 'runs' : null, [...of('running')], SOON).value?.items ?? []
  const waiting = useServer(on ? 'runs' : null, [...of('waiting')], SOON).value?.items ?? []
  const queued = useServer(on ? 'runs' : null, [...of('queued')], SOON).value?.items ?? []
  const inbox = useServer(on ? 'inbox' : null, [{ group: 'needs-me', limit: MANY, ...(system && { system }) }], SOON).value?.items ?? []
  const needs = inbox.filter(i => i.run)
  const asked = new Set(needs.map(i => i.run))
  return { needs, going: [...running, ...waiting, ...queued].filter(r => !asked.has(r.id)) }
}

/** Every time AI did some work: what needs this person, what's going on, then what's finished. */
export default function Runs() {
  const [params] = useSearchParams()
  const company = useCompanyNow()?.membership.company
  const places = usePlaces()
  const [period, setPeriod] = useState(params.get('agent') || params.get('job') ? '29' : '6')
  const [system, setSystem] = useState(params.get('system') ?? '')
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [by, setBy] = useState('')
  const [group, setGroup] = useState<RunsBy>('day')
  // These come from an agent's page or a job.
  const agent = params.get('agent') ?? ''
  const job = params.get('job') ?? ''
  const [narrow, setNarrow] = useState(!!(agent || job))

  const runs = usePages('runs', {
    since: sinceOf(period), ...(system && { system }), ...(type && { type: type as RunType }), ...(status && { status: status as RunStatus }),
    ...(by && { startedBy: by as RunSummary['startedBy']['kind'] }), ...(narrow && agent && { agent }), ...(narrow && job && { job }),
  }, SOON)
  // Someone who filters is looking for certain runs, so they get one list with all of them.
  const looking = !!(type || status || by || narrow)
  const now = useNow(!looking, system)
  const jobs = useServer('jobs', [{}]).value
  const jobName = (inSystem: string, id: string): string => jobs?.find(j => j.system === inSystem && j.id === id)?.name ?? id

  const listed = runs.value?.filter(r => looking || isOver(r.status)) ?? []
  const groups = groupRuns(listed, group, places, jobName)
  // With more to load, only days that are already past the last one are complete.
  const isPart = (at: number) => !!runs.more && (group !== 'day' || at === groups.length - 1)

  return (
    <Frame subtitle={`Every time AI does work${company ? ` for ${company}` : ''}, whoever or whatever started it.`}>
      {!runs.value ? <NoAnswerYet of={runs} /> : (
        <>
          <MayBeOld of={runs} />
          <div className="ops-filters">
            <Pick label="When" value={period} options={PERIODS} onChange={setPeriod} />
            <PickSystem places={places} value={system} onChange={setSystem} />
            <Pick label="Type" all="All types" value={type} options={Object.entries(TYPE)} onChange={setType} />
            <Pick label="Status" all="All statuses" value={status} options={Object.entries(STATUS).map(([k, s]) => [k, s.label])} onChange={setStatus} />
            <Pick label="Started by" all="Started by anyone" value={by} options={[['system', 'A schedule or another app'], ['person', 'A person'], ['agent', 'An agent']]} onChange={setBy} />
            {narrow && <button type="button" className="filter" aria-pressed="true" onClick={() => setNarrow(false)}>Only {agent ? places.agent(system, agent).name : `the job “${jobName(system, job)}”`} ✕</button>}
            <GroupBy options={GROUPS} value={group} onChange={setGroup} />
          </div>
          {!looking && <NeedsYou items={now.needs} places={places} />}
          {!looking && <InProgress runs={now.going} places={places} />}
          {groups.map((g, at) => (
            <section className="jobs-group runs" key={g.key} aria-label={g.title.map(t => t.name).join(' › ')}>
              <div className="jobs-head">
                <h2 className="small">{g.title.map((t, i) => <Fragment key={t.name}>{i > 0 && ' › '}{t.link ? <Link to={t.link}>{t.name}</Link> : t.name}</Fragment>)}</h2>
                <small>{g.runs.length}{isPart(at) ? '+' : ''} {looking ? (g.runs.length === 1 ? 'run' : 'runs') : 'finished'}</small>
              </div>
              <div className="ops-table"><RunTable label={`${g.title.map(t => t.name).join(' › ')} runs`} runs={g.runs} places={places} empty="" oneDay={group === 'day'} /></div>
            </section>
          ))}
          {!listed.length && !runs.more && <p className="card-empty">{looking || system ? 'Nothing with these filters.' : period === '0' ? 'Nothing has finished yet today.' : 'Nothing finished in this period.'}</p>}
          {runs.more && <div><button type="button" className="quiet-link" onClick={runs.more}>Show more</button></div>}
          <p className="ops-note">Agent session: an agent works through one or more playbooks. Prompt step: one AI call inside an automation. Script: code with no AI.</p>
        </>
      )}
    </Frame>
  )
}

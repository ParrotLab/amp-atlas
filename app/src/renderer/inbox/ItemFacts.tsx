import { Link } from 'react-router-dom'
import type { InboxItemDetail, Run } from '../../shared/api/types'
import { useCompanyNow } from '../hooks/useCompany'
import { usePlaces } from '../hooks/usePlaces'
import { useServer } from '../hooks/useServer'
import { AgentLink, PlaceLinks, PlaybookLink } from '../operations/PlaceLinks'
import { StatusPill } from '../operations/RunTable'
import Facts from '../ui/Facts'
import Pill from '../ui/Pill'
import { AgentShape, PersonShape } from '../ui/Shapes'
import { dayClock } from '../utils/clock'
import { jobLink } from '../utils/links'
import { toolName } from '../utils/runWords'
import { count } from '../utils/when'

/** What an inbox item is about, with a link to each page. Runs and jobs are for managers and admins. */
export default function ItemFacts({ item, run }: { item: InboxItemDetail; run: Run | null }) {
  const places = usePlaces()
  const seesRuns = (useCompanyNow()?.membership.person.role ?? 'user') !== 'user'
  const { system, details, from } = item
  const issue = details.type === 'agent_issue' ? details : null
  const action = details.type === 'approve_action' ? details : null
  const jobId = run?.job ?? issue?.job ?? null
  const job = useServer(seesRuns && system && jobId ? 'jobs' : null, [{ system: system ?? '' }]).value?.find(j => j.id === jobId)
  const agent = from.kind === 'agent' ? from.id : issue?.agent

  return (
    <Facts items={[
      ['From', from.kind === 'person' && <span className="name-cell"><PersonShape name={from.name ?? '?'} size={18} />{from.name}</span>],
      ['Agent', agent && <span className="name-cell"><AgentShape state={issue ? 'failed' : 'running'} size={13} /><AgentLink places={places} system={system} id={agent} className="quiet-link" /></span>],
      ['Run', seesRuns && item.run && <span className="name-cell"><Link to={`/operations/runs/${item.run}`}>{run ? dayClock(run.startedAt ?? run.createdAt) : 'Open it'}</Link>{run && <StatusPill status={run.status} />}</span>],
      ['Job', seesRuns && system && jobId && <Link to={jobLink(system, jobId)}>{job?.name ?? jobId}</Link>],
      [run && run.playbooks.length > 1 ? 'Playbooks' : 'Playbook', !!run?.playbooks.length && run.playbooks.map(p => <div key={`${p.system} ${p.id}`}><PlaybookLink places={places} system={p.system} id={p.id} name={p.name} className="quiet-link" /></div>)],
      ['Where', <PlaceLinks key="where" places={places} system={system} subSystem={item.subSystem ?? run?.subSystem} />],
      ['Uses', action && toolName(action.tool)],
      ['Goes to', !!action?.peopleReached && <>{count(action.peopleReached, 'person', 'people')} {action.sensitive && <Pill tone="gate">Sensitive</Pill>}</>],
      ['Tried', !!issue && issue.tries > 1 && `${issue.tries} times`],
    ]} />
  )
}

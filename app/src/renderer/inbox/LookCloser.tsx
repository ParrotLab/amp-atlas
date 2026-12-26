import { useNavigate } from 'react-router-dom'
import type { InboxItemDetail, Run } from '../../shared/api/types'
import Button from '../components/Button'
import { useCompanyNow } from '../hooks/useCompany'
import { usePlaces } from '../hooks/usePlaces'
import { useServer } from '../hooks/useServer'
import Card from '../ui/Card'
import { dayClock } from '../utils/clock'
import { jobLink } from '../utils/links'
import { startsWhen, STATUS } from '../utils/runWords'

/** Everything an inbox item is about, each with a button that opens its page. Runs and jobs are for managers and admins. */
export default function LookCloser({ item, run }: { item: InboxItemDetail; run: Run | null }) {
  const navigate = useNavigate()
  const places = usePlaces()
  const seesRuns = (useCompanyNow()?.membership.person.role ?? 'user') !== 'user'
  const { system, details } = item
  const jobId = run?.job ?? (details.type === 'agent_issue' ? details.job : null)
  const job = useServer(seesRuns && system && jobId ? 'jobs' : null, [{ system: system ?? '' }]).value?.find(j => j.id === jobId)
  const place = places.parts(system, item.subSystem ?? run?.subSystem)
  const [inSystem, inSub] = place

  const doors = [
    seesRuns && item.run && { name: 'This run', about: run ? `${STATUS[run.status].label} · ${dayClock(run.endedAt ?? run.startedAt ?? run.createdAt)}` : '', button: 'Open the run', to: `/operations/runs/${item.run}` },
    seesRuns && system && jobId && { name: 'The job', about: job ? `${job.name}. ${startsWhen(job.trigger)}` : jobId, button: 'Open the job', to: jobLink(system, jobId) },
    ...(run?.playbooks ?? []).map(p => ({ ...places.playbook(p.system, p.id), as: p.name })).map(p => p.link && { name: 'The playbook', about: p.as, button: 'Open the playbook', to: p.link }),
    (inSub ?? inSystem).link && { name: 'Where it belongs', about: place.map(p => p.name).join(' › '), button: inSub ? 'Open the sub-system' : 'Open the system', to: (inSub ?? inSystem).link! },
  ].filter(d => !!d)
  if (!item.run && details.type !== 'agent_issue' || !doors.length) return null

  return (
    <Card title="Look closer">
      <ul className="doors">
        {doors.map(d => (
          <li key={d.to}><b>{d.name}</b><small>{d.about}</small><Button aria-label={d.button === 'Open the playbook' ? `${d.button}: ${d.about}` : undefined} onClick={() => void navigate(d.to)}>{d.button}</Button></li>
        ))}
      </ul>
    </Card>
  )
}

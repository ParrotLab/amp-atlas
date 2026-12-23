import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Job } from '../../shared/api/types'
import Button from '../components/Button'
import ConfirmModal from '../components/ConfirmModal'
import { InfoIcon } from '../components/SystemIcons'
import { useToast } from '../components/Toast'
import { useCompanyNow } from '../hooks/useCompany'
import { usePlaces } from '../hooks/usePlaces'
import { serverChanged, useServer } from '../hooks/useServer'
import DataTable from '../ui/DataTable'
import Pill from '../ui/Pill'
import { MayBeOld, NoAnswerYet } from '../ui/ServerState'
import { AgentShape, PersonShape } from '../ui/Shapes'
import { ago, clockDay } from '../utils/clock'
import { agentState, money, startsWhen } from '../utils/runWords'
import Frame, { Pick, PickSystem } from './Frame'
import NewJobButton from './NewJobButton'
import { AgentLink, PlaceLinks, PlaybookLinks } from './PlaceLinks'
import { StatusPill } from './Runs'

/** Planned work: who does it, when it starts, and whether it's on. */
export default function Jobs() {
  const admin = useCompanyNow()?.membership.person.role === 'admin'
  const navigate = useNavigate()
  const { showToast } = useToast()
  const places = usePlaces()
  const [system, setSystem] = useState('')
  const [owner, setOwner] = useState('')
  const [busy, setBusy] = useState('')
  const [starting, setStarting] = useState<Job | null>(null)
  const loaded = useServer('jobs', [system ? { system } : {}], 30_000)
  const all = loaded.value ?? []
  const owners = [...new Map(all.map(j => [j.owner.login, j.owner.name])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
  const jobs = all.filter(j => !owner || j.owner.login === owner)
  const keyOf = (j: Job) => `${j.system} ${j.id}`

  const pause = async (job: Job) => {
    setBusy(keyOf(job))
    const r = await window.api.server.ask('pauseJob', job.system, job.id, !job.paused)
    setBusy('')
    showToast(r.ok ? (job.paused ? `“${job.name}” is on again.` : `Paused “${job.name}”. A run that already started keeps going.`) : r.error)
    serverChanged()
  }
  const run = async (job: Job) => {
    setStarting(null)
    setBusy(keyOf(job))
    const r = await window.api.server.ask('runJob', job.system, job.id)
    setBusy('')
    serverChanged()
    if (r.ok) { showToast(`Started “${job.name}”.`); void navigate(`/operations/runs/${r.value.id}`) } else showToast(r.error)
  }

  return (
    <Frame subtitle="A job is planned work: one agent, the playbooks it runs, when it runs, and who owns it." actions={<NewJobButton />}>
      {!loaded.value ? <NoAnswerYet of={loaded} /> : (
        <>
          <MayBeOld of={loaded} />
          <div className="ops-filters">
            <PickSystem places={places} value={system} onChange={setSystem} />
            <Pick label="Owner" all="All owners" value={owner} options={owners} onChange={setOwner} />
          </div>
          <div className="ops-table">
            <DataTable
              label="Jobs" rows={jobs} rowKey={keyOf} empty={all.length ? 'No jobs with these filters.' : 'No jobs yet. A new one starts as a draft.'}
              columns={[
                { key: 'job', header: 'Job', cell: j => <><Link className="job-name" to={`/operations?system=${encodeURIComponent(j.system)}&job=${encodeURIComponent(j.id)}`} title="See its runs">{j.name}</Link><small><PlaceLinks places={places} system={j.system} subSystem={places.subSystemOf(j.system, j.playbooks)} /></small>{j.description && <small>{j.description}</small>}{j.problem && <small className="job-problem">Can’t run: {j.problem}</small>}</> },
                { key: 'agent', header: 'Agent', cell: j => <span className="name-cell"><AgentShape state={agentState(j.lastRun?.status)} size={13} /><AgentLink places={places} system={j.system} id={j.agent} /></span> },
                { key: 'playbooks', header: 'Playbooks', cell: j => <span className="ops-quiet"><PlaybookLinks places={places} system={j.system} ids={j.playbooks} /></span> },
                { key: 'starts', header: 'Starts', cell: j => <>{startsWhen(j.trigger)}{j.nextAt && <small>Next {clockDay(j.nextAt)}</small>}</> },
                { key: 'owner', header: 'Owner', cell: j => <span className="name-cell"><PersonShape name={j.owner.name} size={20} />{j.owner.name}</span> },
                ...admin ? [{ key: 'budget', header: 'Budget', cell: (j: Job) => <span className="no-wrap">{j.budgetUsd ? `${money(j.budgetUsd)} a run` : 'Usual'}</span> }] : [],
                { key: 'saves', header: 'A run saves', cell: j => j.humanMinutesSaved == null ? <span className="ops-quiet">Not set</span> : <><span className="no-wrap">{j.humanMinutesSaved} min</span>{j.humanHourlyUsd != null && <small className="no-wrap">at {money(j.humanHourlyUsd)} an hour</small>}</> },
                { key: 'last', header: 'Last run', cell: j => j.lastRun ? <Link className="job-last" to={`/operations/runs/${j.lastRun.id}`}><StatusPill status={j.lastRun.status} /><small>{ago(j.lastRun.createdAt)}</small></Link> : <span className="ops-quiet">Not yet</span> },
                {
                  key: 'on', header: admin ? 'On' : '', cell: j => admin ? (
                    <span className="job-actions">
                      <button type="button" className="switch" role="switch" aria-checked={!j.paused} aria-label={`${j.name} is on`} disabled={busy === keyOf(j)} title={j.paused ? `Paused by ${j.paused.by.name}, ${clockDay(j.paused.at)}` : undefined} onClick={() => void pause(j)}>{j.paused ? 'Paused' : 'On'}</button>
                      <Button size="sm" disabled={!!j.problem || !!j.paused || busy === keyOf(j)} aria-label={`Run ${j.name} now`} onClick={() => setStarting(j)}>Run now</Button>
                    </span>
                  ) : <Pill tone={j.paused ? 'neutral' : 'good'}>{j.paused ? 'Paused' : 'On'}</Pill>,
                },
              ]}
            />
          </div>
          <p className="ops-notice"><InfoIcon size={18} />{`Jobs live with each system’s playbooks. Changing one makes a draft, like any other change.${admin ? ' The on and off switch works right away, and only admins see it.' : ''}`}</p>
        </>
      )}
      <ConfirmModal
        isOpen={!!starting} title={`Run “${starting?.name}” now?`} confirmLabel="Run it now"
        message="The agent starts right away. Anything that needs a person’s approval still waits in the inbox." onConfirm={() => void run(starting!)} onCancel={() => setStarting(null)}
      />
    </Frame>
  )
}

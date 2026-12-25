import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import ConfirmModal from '../components/ConfirmModal'
import Modal from '../components/Modal'
import { useToast } from '../components/Toast'
import { useCompanyNow } from '../hooks/useCompany'
import { usePlaces } from '../hooks/usePlaces'
import { serverChanged, useServer } from '../hooks/useServer'
import Card from '../ui/Card'
import Pill from '../ui/Pill'
import { ago, clockDay } from '../utils/clock'
import { isOver, startsWhen } from '../utils/runWords'
import RunTable from './RunTable'
import './Operations.css'

const SOON = 15_000

/** What the server knows about one agent. Everything is null for people who don't see runs, and without a server. */
export function useAgentNow(system: string | null, id: string) {
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  const sees = role !== 'user' && !!system
  const agent = useServer(sees ? 'agent' : null, [system ?? '', id], SOON).value
  const runs = useServer(sees ? 'runs' : null, [{ system: system ?? '', agent: id, limit: 5 }], SOON).value?.items ?? null
  return { agent, runs, admin: role === 'admin' }
}
type AgentNow = ReturnType<typeof useAgentNow>

/** Pausing an agent and starting one of its jobs, for admins. */
export function AgentControls({ now: { agent, admin } }: { now: AgentNow }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [open, setOpen] = useState<'pause' | 'run' | null>(null)
  const jobs = useServer(admin && agent ? 'jobs' : null, [{ system: agent?.system ?? '' }]).value?.filter(j => j.agent === agent?.id) ?? []
  if (!admin || !agent) return null

  const pause = async () => {
    setOpen(null)
    const r = await window.api.server.ask('pauseAgent', agent.system, agent.id, !agent.paused)
    showToast(r.ok ? (agent.paused ? `${agent.name} can work again.` : `Paused ${agent.name}. It won’t start anything new.`) : r.error)
    serverChanged()
  }
  const run = async (job: string) => {
    setOpen(null)
    const r = await window.api.server.ask('runJob', agent.system, job)
    serverChanged()
    if (r.ok) void navigate(`/operations/runs/${r.value.id}`)
    else showToast(r.error)
  }
  return (
    <>
      {agent.paused ? <Button onClick={() => void pause()}>Let it work again</Button> : <Button onClick={() => setOpen('pause')}>Pause</Button>}
      {jobs.length > 0 && !agent.paused && <Button variant="primary" onClick={() => setOpen('run')}>Run a job now</Button>}
      <ConfirmModal isOpen={open === 'pause'} title={`Pause ${agent.name}?`} message="It won’t start anything new until an admin turns it back on. Work it already started keeps going." confirmLabel="Pause it" onConfirm={() => void pause()} onCancel={() => setOpen(null)} />
      <Modal isOpen={open === 'run'} onClose={() => setOpen(null)} title="Run a job now" subtitle="It starts right away. Anything that needs a person’s approval still waits in the inbox.">
        {jobs.map(j => (
          <div className="row" key={j.id}>
            <span className="row-text"><b>{j.name}</b><small>{j.problem ? `Can’t run: ${j.problem}` : j.paused ? 'Paused' : startsWhen(j.trigger)}</small></span>
            <Button size="sm" variant="primary" disabled={!!j.problem || !!j.paused} aria-label={`Run ${j.name}`} onClick={() => void run(j.id)}>Run</Button>
          </div>
        ))}
      </Modal>
    </>
  )
}

/** What it's working on this minute. */
export function RightNow({ now: { agent, runs } }: { now: AgentNow }) {
  if (!agent) return null
  const going = runs?.filter(r => !isOver(r.status)) ?? []
  return (
    <Card title="Right now">
      {agent.paused && <p className="card-empty"><Pill>Paused</Pill> by {agent.paused.by.name}, {clockDay(agent.paused.at)}. It won’t start anything new.</p>}
      {going.map(r => (
        <Link className="row" key={r.id} to={`/operations/runs/${r.id}`}>
          <span className="row-text"><b>{r.title}</b><small>{r.status === 'waiting' ? 'Waiting on a person' : r.step?.name ?? (r.status === 'queued' ? 'About to start' : 'Working on it')} · started {ago(r.startedAt ?? r.createdAt)}</small></span>
        </Link>
      ))}
      {!going.length && !agent.paused && <p className="card-empty">Nothing. {agent.lastRun ? `Its last run was ${ago(agent.lastRun.createdAt)}.` : 'It hasn’t run yet.'}</p>}
    </Card>
  )
}

export function RunLog({ now: { agent, runs } }: { now: AgentNow }) {
  const places = usePlaces()
  if (!agent || !runs) return null
  return (
    <Card title="Run log" flush action={<Link className="quiet-link" to={`/operations?system=${encodeURIComponent(agent.system)}&agent=${encodeURIComponent(agent.id)}`}>See all runs</Link>}>
      <div className="ops-table"><RunTable short runs={runs} places={places} empty="It hasn’t run yet." /></div>
    </Card>
  )
}

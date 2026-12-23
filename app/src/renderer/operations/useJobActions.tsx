import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Job } from '../../shared/api/types'
import ConfirmModal from '../components/ConfirmModal'
import { useToast } from '../components/Toast'
import { serverChanged } from '../hooks/useServer'
import { clockDay } from '../utils/clock'

interface JobActions {
  busy: (job: Job) => boolean
  pause: (job: Job) => void
  /** Asks first, then starts it and opens the run. */
  start: (job: Job) => void
  dialog: ReactNode
}

/** Pausing a job and starting it by hand. The server only lets admins do either. */
export function useJobActions(): JobActions {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [working, setWorking] = useState('')
  const [starting, setStarting] = useState<Job | null>(null)
  const keyOf = (job: Job) => `${job.system} ${job.id}`

  const pause = async (job: Job) => {
    setWorking(keyOf(job))
    const r = await window.api.server.ask('pauseJob', job.system, job.id, !job.paused)
    setWorking('')
    showToast(r.ok ? (job.paused ? `“${job.name}” is on again.` : `Paused “${job.name}”. A run that already started keeps going.`) : r.error)
    serverChanged()
  }
  const run = async (job: Job) => {
    setStarting(null)
    setWorking(keyOf(job))
    const r = await window.api.server.ask('runJob', job.system, job.id)
    setWorking('')
    serverChanged()
    if (r.ok) { showToast(`Started “${job.name}”.`); void navigate(`/operations/runs/${r.value.id}`) } else showToast(r.error)
  }

  return {
    busy: job => working === keyOf(job),
    pause: job => void pause(job),
    start: setStarting,
    dialog: (
      <ConfirmModal
        isOpen={!!starting} title={`Run “${starting?.name}” now?`} confirmLabel="Run it now"
        message="The agent starts right away. Anything that needs a person’s approval still waits in the inbox." onConfirm={() => void run(starting!)} onCancel={() => setStarting(null)}
      />
    ),
  }
}

export const JobSwitch = ({ job, actions, words }: { job: Job; actions: JobActions; words?: boolean }) => (
  <button
    type="button" className="switch" role="switch" aria-checked={!job.paused} aria-label={`${job.name} is on`} disabled={actions.busy(job)}
    title={job.paused ? `Paused by ${job.paused.by.name}, ${clockDay(job.paused.at)}` : undefined} onClick={() => actions.pause(job)}
  >{job.paused ? 'Paused' : words && 'On'}</button>
)

import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { StopState } from '../../shared/api/ask'
import Button from '../components/Button'
import ConfirmModal from '../components/ConfirmModal'
import { useToast } from '../components/Toast'
import { serverChanged, useServer } from '../hooks/useServer'
import { count, when } from '../utils/when'

const by = ({ at, by }: NonNullable<StopState['stopped']>) => `${by.name} stopped them ${when(at)}`

/** Said on every page of Operations while everything is stopped, so nobody wonders why nothing runs. */
export function StoppedNote() {
  const { value } = useServer('stop', [], 60_000)
  if (!value?.stopped) return null
  return <p className="stopped-note" role="status"><b>All agents are stopped.</b> {by(value.stopped)}. An admin can start them again in <Link to="/settings/guardrails">Guardrails</Link>.</p>
}

/** One button that stops every agent, for when something goes wrong. */
export default function StopAll() {
  const { value, failure } = useServer('stop', [], 30_000)
  const { showToast } = useToast()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const stopped = value?.stopped ?? null

  const set = async (stop: boolean) => {
    setAsking(false)
    setBusy(true)
    const answer = await window.api.server.ask('stopAll', stop)
    setBusy(false)
    if (!answer.ok) showToast(`${stop ? 'The agents may still be running.' : 'The agents are still stopped.'} ${answer.error}`)
    else showToast(stop ? 'Every agent is stopped.' : 'Agents can work again.')
    serverChanged()
  }
  const note = failure?.reason === 'not_connected' ? 'Nothing runs by itself yet, because Atlas isn’t connected to a server.'
    : failure && !value ? failure.error
    : stopped ? `${by(stopped)}. Runs that were open carry on where they were.`
    : `Pauses every job and running session right away. Nothing is lost.${value?.runs ? ` ${count(value.runs, 'run')} open now.` : ''}`

  return (
    <section className={`set-card stop-all${stopped ? ' stopped' : ''}`}>
      <span><b>{stopped ? 'All agents are stopped' : 'Stop all agents'}</b><small>{note}</small></span>
      {stopped
        ? <Button variant="primary" disabled={busy} onClick={() => void set(false)}>{busy ? 'Starting…' : 'Start again'}</Button>
        : failure?.reason !== 'not_connected' && <Button variant="danger" disabled={busy} onClick={() => setAsking(true)}>{busy ? 'Stopping…' : 'Stop all agents'}</Button>}
      <ConfirmModal
        isOpen={asking} danger title="Stop all agents?" confirmLabel="Stop them all"
        message="Every job and running session pauses right away, in every system. Nothing starts until an admin starts them again."
        onConfirm={() => void set(true)} onCancel={() => setAsking(false)}
      />
    </section>
  )
}

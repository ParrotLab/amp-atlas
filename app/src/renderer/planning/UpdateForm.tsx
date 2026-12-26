import { useState } from 'react'
import { GOING, type Going } from '../../shared/planning/planning'
import Button from '../components/Button'
import { Filters } from '../ui/Card'
import type { UpdateAnswers, UpdateKind } from './planWrite'

const ASKS: Record<UpdateKind, { title: string; why: string }> = {
  progress: { title: 'Write an update', why: 'What changed since the last one?' },
  finish: { title: 'Finish this project', why: 'What changed, and who looks after it now?' },
  more: { title: 'Ask for more time', why: 'How much more, why, and what would you cut if the answer is no?' },
  stop: { title: 'Stop this project', why: 'Why are you stopping, and what did you learn?' },
}

interface Props {
  start: { kind: UpdateKind; going?: Going; ends?: string }
  onSave: (answers: UpdateAnswers) => Promise<boolean>
  onClose: () => void
}

/** An update to a project. Finishing, extending and stopping it all start here, so there's always a reason written down. */
export default function UpdateForm({ start, onSave, onClose }: Props) {
  const { kind } = start
  const [going, setGoing] = useState<Going>(start.going ?? 'on-track')
  const [why, setWhy] = useState('')
  const [next, setNext] = useState('')
  const [ends, setEnds] = useState(start.ends ?? '')
  const [saving, setSaving] = useState(false)
  const ready = !!why.trim() && !saving
  const save = async () => {
    if (!ready) return
    setSaving(true)
    const saved = await onSave({ kind, going, why, next, ends: kind === 'more' ? ends : '' })
    setSaving(false)
    if (saved) onClose()
  }
  return (
    <form className="card plan-update" aria-label={ASKS[kind].title} onSubmit={e => { e.preventDefault(); void save() }}>
      <h2>{ASKS[kind].title}</h2>
      {kind === 'progress' && <Filters label="How it’s going" value={going} onChange={setGoing} options={(Object.keys(GOING) as Going[]).map(value => ({ value, label: GOING[value] }))} />}
      <label><span>{ASKS[kind].why}</span><textarea autoFocus rows={3} maxLength={2000} value={why} onChange={e => setWhy(e.target.value)} /></label>
      {kind === 'more' && <label><span>New end date <small>Optional</small></span><input type="date" value={ends} onChange={e => setEnds(e.target.value)} /></label>}
      {(kind === 'progress' || kind === 'more') && <label><span>What’s next? <small>Optional</small></span><textarea rows={2} maxLength={1000} value={next} onChange={e => setNext(e.target.value)} /></label>}
      <footer>
        <Button variant="primary" type="submit" disabled={!ready}>{saving ? 'Saving…' : 'Save the update'}</Button>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <small>Everyone on the project sees why, so this can’t be empty.</small>
      </footer>
    </form>
  )
}

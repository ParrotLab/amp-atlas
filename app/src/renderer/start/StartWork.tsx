import { useState } from 'react'
import Button from '../components/Button'
import Input from '../components/Input'
import Modal from '../components/Modal'
import Select from '../components/Select'
import { useToast } from '../components/Toast'
import { useAskClaude } from '../system/useAskClaude'
import { logCrumb } from '../utils/breadcrumb'
import { titleFrom, waitFor } from '../utils/cloudWork'
import './StartWork.css'

interface StartWorkProps {
  /** Where it can start. The person picks one when there's more than one. */
  systems: { id: string; name: string; folder: string }[]
  /** The file they were reading, by its path in the system. */
  file?: { path: string; name: string }
  /** Make a draft and show it. Resolves to its folder, or null when that didn't work. */
  onCreate: (systemId: string, name: string) => Promise<string | null>
  onClose: () => void
  /** More for Claude to know, such as which project this is part of. */
  context?: string
}

const WAYS = [
  { id: 'claude', name: 'Work with Claude', says: 'Tell Claude what to change. It works in the cloud and the result comes back here as your draft.', note: 'Nothing to install. Works on any computer.' },
  { id: 'myself', name: 'Edit it myself', says: 'Opens the editor on your own private copy. It saves as you type.', note: 'Best for wording and small fixes.' },
] as const

/** Start a change: ask Claude for it, or open an editor on a private copy. */
export default function StartWork({ systems, file, onCreate, onClose, context }: StartWorkProps) {
  const { showToast } = useToast()
  const askHere = useAskClaude()
  const [way, setWay] = useState<'claude' | 'myself'>('claude')
  const [chosen, setChosen] = useState(systems[0].id)
  const [request, setRequest] = useState('')
  const [name, setName] = useState('')
  const [working, setWorking] = useState(false)
  const system = systems.find(s => s.id === chosen) ?? systems[0]
  const asked = request.trim()
  const forClaude = context ? `${asked}\n\n${context}` : asked

  const run = async (start: () => Promise<boolean>) => {
    if (working) return
    setWorking(true)
    const started = await start().catch(() => false)
    setWorking(false)
    if (started) onClose()
  }
  const inCloud = () => run(async () => {
    const r = await window.api.claude.startInCloud(system.folder, forClaude, file?.path)
    if (!r.ok || !r.id) { showToast(r.error ?? 'Claude didn’t open. Try again.'); return false }
    waitFor({ id: r.id, systemId: system.id, title: titleFrom(asked) })
    logCrumb('started work with Claude in the cloud')
    showToast('Claude opened in your browser. Send the message there, and Atlas brings the result back as a draft.')
    return true
  })
  const onThisComputer = () => run(async () => {
    const folder = await onCreate(system.id, titleFrom(asked))
    if (folder) await askHere(folder, 'desktop', file ? `${forClaude}\n\nThe file to change: ${file.path}` : forClaude)
    return !!folder
  })
  const myself = () => run(async () => !!await onCreate(system.id, name.trim()))

  return (
    <Modal
      isOpen
      maxWidth={600}
      onClose={onClose}
      title="How do you want to work?"
      subtitle={file ? `Changing ${file.name} in ${system.name}` : 'Either way it’s your own draft, and nobody else sees a change until it’s approved.'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          {way === 'claude'
            ? <Button variant="primary" disabled={!asked || working} onClick={() => void inCloud()}>{working ? 'Opening…' : 'Open in Claude'}</Button>
            : <Button variant="primary" disabled={!name.trim() || working} onClick={() => void myself()}>{working ? 'Creating…' : 'Create draft'}</Button>}
        </>
      }
    >
      <div className="start-ways" role="radiogroup" aria-label="How do you want to work?">
        {WAYS.map(w => (
          <label key={w.id} className="start-way">
            <input type="radio" name="way" checked={way === w.id} onChange={() => setWay(w.id)} aria-label={w.name} />
            <b>{w.name}</b><span>{w.says}</span><small>{w.note}</small>
          </label>
        ))}
      </div>
      {systems.length > 1 && (
        <div className="start-field">
          <span>System</span>
          <Select required label="System" value={system.id} options={systems.map(s => s.id)} labels={Object.fromEntries(systems.map(s => [s.id, s.name]))} onChange={setChosen} />
        </div>
      )}
      {way === 'claude' ? (
        <>
          <label className="start-field">
            <span>What should change?</span>
            <textarea autoFocus rows={4} maxLength={4000} value={request} onChange={e => setRequest(e.target.value)} placeholder="Say it the way you’d tell a teammate." />
          </label>
          <p className="start-note">
            Claude gets {file ? 'the file and ' : ''}this system’s own instructions by itself.{' '}
            <button type="button" className="quiet-link" disabled={!asked || working} onClick={() => void onThisComputer()}>Use my computer instead</button>
          </p>
        </>
      ) : (
        <label className="start-field">
          <span>Name your draft</span>
          <Input autoFocus type="text" maxLength={48} placeholder="A few words, like a title" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && name.trim()) void myself() }} />
        </label>
      )}
      <ol className="start-steps">
        <li>You make a draft</li><li>You send it for approval</li><li>A manager approves it, and it’s published</li>
      </ol>
    </Modal>
  )
}

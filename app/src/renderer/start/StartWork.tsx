import { useState } from 'react'
import Button from '../components/Button'
import Input from '../components/Input'
import Modal from '../components/Modal'
import Select from '../components/Select'
import './StartWork.css'

interface StartWorkProps {
  /** Where it can start. The person picks one when there's more than one. */
  systems: { id: string; name: string; folder: string }[]
  /** What it's for, such as the file they were reading or the project it's part of. */
  about?: string
  /** Make a draft and show it. Resolves to null when that didn't work. */
  onCreate: (systemId: string, name: string) => Promise<unknown>
  onClose: () => void
}

/** Start a change, on a private copy with a name. */
export default function StartWork({ systems, about, onCreate, onClose }: StartWorkProps) {
  const [chosen, setChosen] = useState(systems[0].id)
  const [name, setName] = useState('')
  const [working, setWorking] = useState(false)
  const system = systems.find(s => s.id === chosen) ?? systems[0]

  const create = async () => {
    if (working || !name.trim()) return
    setWorking(true)
    const made = await onCreate(system.id, name.trim()).catch(() => null)
    setWorking(false)
    if (made) onClose()
  }

  return (
    <Modal
      isOpen
      maxWidth={520}
      onClose={onClose}
      title="Start a draft"
      subtitle={about ?? 'It’s your own private copy. Nobody else sees a change until it’s approved.'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim() || working} onClick={() => void create()}>{working ? 'Starting…' : 'Start'}</Button>
        </>
      }
    >
      <label className="start-field">
        <span>What are you changing?</span>
        <Input autoFocus type="text" maxLength={48} placeholder="A few words, like a title" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void create() }} />
      </label>
      {systems.length > 1 && (
        <div className="start-field">
          <span>Which system are the files in?</span>
          <Select required label="System" value={system.id} options={systems.map(s => s.id)} labels={Object.fromEntries(systems.map(s => [s.id, s.name]))} onChange={setChosen} />
        </div>
      )}
      <ol className="start-steps">
        <li>You make your changes</li><li>You send them for approval</li><li>Once they’re approved, they’re published</li>
      </ol>
    </Modal>
  )
}

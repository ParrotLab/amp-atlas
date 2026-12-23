import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { RunMode } from '../../shared/system/readSystem'
import Button from '../components/Button'
import Input from '../components/Input'
import Modal from '../components/Modal'
import Select from '../components/Select'
import { draftNameFor, placeFor, type NewItem, type NewItemKind } from '../utils/newItem'
import type { SystemContents } from './useSystemContents'
import './NewItemDialog.css'

export interface NewItemAnswers extends NewItem {
  /** The id of the agent that runs it, or ''. */
  agent: string
  askClaude: boolean
}

interface NewItemDialogProps {
  start: { kind: NewItemKind; subSystem: string }
  contents: SystemContents
  /** The open draft's name. Without one, the new item gets a draft of its own. */
  draftName?: string
  /** Resolves to false when it couldn't be made, so nothing typed is lost. */
  onCreate: (answers: NewItemAnswers) => Promise<boolean>
  onClose: () => void
}

function Choices<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="new-item-choices" role="radiogroup" aria-label={label}>
      {options.map(o => (
        <label key={o.value} className={value === o.value ? 'chosen' : ''}>
          <input type="radio" name={label} checked={value === o.value} onChange={() => onChange(o.value)} />{o.label}
        </label>
      ))}
    </div>
  )
}

const Field = ({ label, hint, wide, children }: { label: string; hint?: ReactNode; wide?: boolean; children: ReactNode }) => (
  <div className={`new-item-field${wide ? ' wide' : ''}`}>
    <span className="new-item-label">{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </div>
)

/** Everything a new playbook, SOP or project needs to start out right. */
export default function NewItemDialog({ start, contents, draftName, onCreate, onClose }: NewItemDialogProps) {
  const { subSystems, agents } = contents.system
  const [item, setItem] = useState<NewItemAnswers>({
    kind: start.kind, subSystem: start.subSystem, name: '', runMode: 'interactive', agent: '', purpose: '', askClaude: false,
  })
  const [working, setWorking] = useState(false)
  const set = (change: Partial<NewItemAnswers>) => setItem(i => ({ ...i, ...change }))
  const nameBox = useRef<HTMLInputElement>(null)
  useEffect(() => { nameBox.current?.focus() }, [])

  const isProject = item.kind === 'project'
  const place = placeFor(item)
  const taken = !!place && contents.files.some(f => f.toLowerCase().startsWith(`${place.folder.toLowerCase()}/`))
  // Playbooks are named after their sub-system, so that has to be picked first.
  const needsSubSystem = !isProject && subSystems.length > 0 && !item.subSystem
  const ready = !!place && !taken && !needsSubSystem && !working
  const what = { playbook: 'playbook', sop: 'SOP', project: 'project' }[item.kind]

  const create = async () => {
    if (!ready) return
    setWorking(true)
    const made = await onCreate({ ...item, askClaude: item.askClaude && !!item.purpose.trim(), agent: item.kind === 'playbook' ? item.agent : '' })
    setWorking(false)
    if (made) onClose()
  }

  return (
    <Modal
      isOpen
      onClose={working ? () => {} : onClose}
      title={`New ${what}`}
      subtitle={`${draftName ? 'Goes into the draft you have open.' : 'Starts on a new draft.'} Nothing is live until it’s reviewed and published.`}
      maxWidth={560}
      footer={
        <>
          <span className="new-item-draft">{draftName ? `Draft: “${draftName}”` : place && `New draft: “${draftNameFor(item.name)}”`}</span>
          <Button variant="ghost" disabled={working} onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!ready} onClick={create}>{working ? 'Creating…' : draftName ? `Create ${what}` : 'Create draft'}</Button>
        </>
      }
    >
      <div className="new-item">
        {subSystems.length > 0 && (
          <Field label="Sub-system" wide={isProject}>
            <Select
              label="Sub-system"
              value={item.subSystem}
              options={subSystems.map(s => s.id)}
              labels={Object.fromEntries(subSystems.map(s => [s.id, s.name]))}
              placeholder={isProject ? 'Whole system' : 'Choose one'}
              onChange={subSystem => set({ subSystem })}
            />
          </Field>
        )}
        {!isProject && (
          <Field label="Kind" wide={!subSystems.length} hint={item.kind === 'sop' ? 'A person follows it, step by step.' : 'An agent runs it, or a person runs it with Claude.'}>
            <Choices label="Kind" value={item.kind} onChange={kind => set({ kind })} options={[{ value: 'playbook', label: 'Playbook' }, { value: 'sop', label: 'SOP' }]} />
          </Field>
        )}
        <Field label="Name" wide hint={taken && <span role="alert">There’s already a {what} with this name.</span>}>
          <Input ref={nameBox} aria-label="Name" maxLength={60} value={item.name} onChange={e => set({ name: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') void create() }} />
        </Field>
        {item.kind === 'playbook' && (
          <>
            <Field label="Run mode" hint={item.runMode === 'autonomous' ? 'Runs without anyone there. A person reviews what it made.' : 'A person is there while it runs.'} wide={!agents.length}>
              <Choices<RunMode> label="Run mode" value={item.runMode} onChange={runMode => set({ runMode })} options={[{ value: 'interactive', label: 'Interactive' }, { value: 'autonomous', label: 'Autonomous' }]} />
            </Field>
            {agents.length > 0 && (
              <Field label="Run by" hint={item.agent && 'Adds it to the agent’s list of playbooks.'}>
                <Select
                  label="Run by"
                  value={item.agent}
                  options={agents.map(a => a.id)}
                  labels={Object.fromEntries(agents.map(a => [a.id, a.name]))}
                  placeholder="No agent"
                  onChange={agent => set({ agent })}
                />
              </Field>
            )}
          </>
        )}
        <Field label={isProject ? 'What problem does it solve?' : 'What should it do?'} wide>
          <textarea className="input" aria-label={isProject ? 'What problem does it solve?' : 'What should it do?'} rows={3} value={item.purpose} onChange={e => set({ purpose: e.target.value })} />
        </Field>
        <label className={`new-item-claude wide${item.purpose.trim() ? '' : ' off'}`}>
          <input type="checkbox" checked={item.askClaude && !!item.purpose.trim()} disabled={!item.purpose.trim()} onChange={e => set({ askClaude: e.target.checked })} />
          <span><b>Write it with Claude.</b> Opens your Claude in this draft with what you wrote above, ready to send.</span>
        </label>
        {place && !needsSubSystem && <code className="wide">{isProject ? `${place.folder}/` : place.files[0]}</code>}
      </div>
    </Modal>
  )
}

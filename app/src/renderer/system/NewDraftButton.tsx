import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import NewDraftModal from '../components/NewDraftModal'
import Select from '../components/Select'
import { useToast } from '../components/Toast'
import type { OpenSystem } from '../hooks/useEverySystem'
import { logCrumb } from '../utils/breadcrumb'
import { registerDraft } from '../utils/draftStore'
import { rememberDraft } from '../utils/openVersion'

/** Start a draft from any page, then open it. Asks which system when there's more than one. */
export default function NewDraftButton({ systems }: { systems: OpenSystem[] }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState('')
  const system = systems.find(s => s.id === chosen) ?? systems[0]

  const create = async (name: string) => {
    const r = await window.api.drafts.create(system.folder, name)
    if (!r.ok || !r.branch) { showToast(`Couldn’t create the draft. ${r.error ?? ''}`); return }
    logCrumb(`created draft "${name}"`)
    registerDraft(system.id, r.branch, name)
    rememberDraft(system.id, r.branch)
    void navigate(`/system/${system.id}`)
    if (r.pulled === false) showToast('Draft created. Atlas couldn’t check for newer published changes first.')
  }

  if (!system) return null
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>+ New draft</Button>
      <NewDraftModal isOpen={open} onClose={() => setOpen(false)} onCreate={create}>
        {systems.length > 1 && (
          <>
            <div className="modal-field-label" style={{ marginTop: 16 }}>System</div>
            <Select required label="System" value={system.id} options={systems.map(s => s.id)} labels={Object.fromEntries(systems.map(s => [s.id, s.name]))} onChange={setChosen} />
          </>
        )}
      </NewDraftModal>
    </>
  )
}

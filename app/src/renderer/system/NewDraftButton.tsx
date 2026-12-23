import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import { useToast } from '../components/Toast'
import type { OpenSystem } from '../hooks/useEverySystem'
import StartWork from '../start/StartWork'
import { logCrumb } from '../utils/breadcrumb'
import { registerDraft } from '../utils/draftStore'
import { rememberDraft } from '../utils/openVersion'

/** Start a draft from any page, then open it. Asks which system when there's more than one. */
export default function NewDraftButton({ systems }: { systems: OpenSystem[] }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [open, setOpen] = useState(false)

  const create = async (systemId: string, name: string): Promise<string | null> => {
    const system = systems.find(s => s.id === systemId)!
    const r = await window.api.drafts.create(system.folder, name)
    if (!r.ok || !r.branch) { showToast(`Couldn’t create the draft. ${r.error ?? ''}`); return null }
    logCrumb(`created draft "${name}"`)
    registerDraft(system.id, r.branch, name)
    rememberDraft(system.id, r.branch)
    void navigate(`/system/${system.id}`)
    if (r.pulled === false) showToast('Draft created. Atlas couldn’t check for newer published changes first.')
    return r.folder ?? null
  }

  if (!systems.length) return null
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>+ New draft</Button>
      {open && <StartWork systems={systems} onCreate={create} onClose={() => setOpen(false)} />}
    </>
  )
}

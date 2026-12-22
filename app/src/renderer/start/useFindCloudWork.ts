import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { markFound, stillLooking, useCloudWork } from '../utils/cloudWork'
import { registerDraft } from '../utils/draftStore'
import { showDraft } from '../utils/openVersion'
import { getSystem } from '../utils/systemStore'

const LOOK_EVERY = 60_000

/** While Claude is working in the cloud, look for what it made and bring it here as a draft. */
export function useFindCloudWork(): void {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const any = useCloudWork().length > 0

  useEffect(() => {
    if (!any) return
    let busy = false
    const look = async () => {
      if (busy) return
      busy = true
      try {
        const work = stillLooking()
        for (const systemId of new Set(work.map(w => w.systemId))) {
          const system = getSystem(systemId)
          if (!system?.folderPath) continue
          const mine = work.filter(w => w.systemId === systemId)
          const { found = [] } = await window.api.drafts.findCloudWork(system.folderPath, mine.map(({ id, branch }) => ({ id, branch })))
          for (const { id, branch } of found) {
            const waited = mine.find(w => w.id === id)
            // Someone can stop waiting while Atlas looks.
            if (!waited || waited.branch || !stillLooking().some(w => w.id === id)) continue
            registerDraft(systemId, branch, waited.title)
            markFound(id, branch)
            showToast(`Claude finished some work on “${waited.title}”. It’s here as your draft.`, {
              label: 'Open it', onClick: () => { showDraft(systemId, branch); void navigate(`/system/${systemId}`) },
            })
          }
        }
      } finally { busy = false }
    }
    const soon = () => void look().catch(() => {})
    soon()
    const timer = setInterval(soon, LOOK_EVERY)
    window.addEventListener('focus', soon)
    return () => { clearInterval(timer); window.removeEventListener('focus', soon) }
  }, [any, navigate, showToast])
}

import { useNavigate } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { openVersion } from '../utils/openVersion'
import type { WorkItem } from '../utils/workItems'

/** Open some work where its next step happens: your own draft to keep going, someone else's to review it. */
export function useOpenWork() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  return async (item: WorkItem) => {
    if (item.number !== undefined && !(item.mine && item.here)) { void navigate(`/review/${item.system.id}/${item.number}`); return }
    const r = await openVersion({ id: item.system.id, folderPath: item.system.folder }, item.branch, true)
    if (!r.ok) { showToast(`Couldn’t open the draft. ${r.error ?? ''}`); return }
    void navigate(`/system/${item.system.id}`)
  }
}

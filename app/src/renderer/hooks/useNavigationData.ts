import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { getSystems, SYSTEMS_CHANGED_EVENT } from '../utils/systemStore'

/** The systems to list, re-read on route change and whenever one is added, edited or removed. */
export function useSystems() {
  const { pathname } = useLocation()
  const [systems, setSystems] = useState(getSystems)
  useEffect(() => {
    const reread = () => setSystems(getSystems())
    reread()
    window.addEventListener(SYSTEMS_CHANGED_EVENT, reread)
    return () => window.removeEventListener(SYSTEMS_CHANGED_EVENT, reread)
  }, [pathname])
  return systems
}

/** How many reviews are waiting on this user across all connected systems (one API call each). */
export function useReviewCount(login: string) {
  const { pathname } = useLocation()
  const [reviewCount, setReviewCount] = useState(0)
  useEffect(() => {
    if (!login) return
    let cancelled = false
    ;(async () => {
      let total = 0
      for (const sys of getSystems()) {
        if (!sys.folderPath) continue
        const r = await window.api.git.reviewRequestCount(sys.folderPath, login)
        if (r.ok) total += r.count
      }
      if (!cancelled) setReviewCount(total)
    })()
    return () => { cancelled = true }
  }, [login, pathname])
  return reviewCount
}

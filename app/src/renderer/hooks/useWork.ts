import { useEffect, useMemo, useState } from 'react'
import { allWork, type AllWork, type SystemWork } from '../utils/workItems'
import type { OpenSystem, WholeCompany } from './useEverySystem'
import { useProfile } from './useProfile'

// Kept between pages, like what's inside the systems, so going back to one shows something at once.
let last: SystemWork[] | null = null
export const forgetWork = (): void => { last = null }

async function readWork(system: OpenSystem): Promise<SystemWork> {
  const [local, reviews] = await Promise.all([
    window.api.system.work(system.folder).catch(() => null),
    window.api.git.listPRs(system.folder).catch(() => null),
  ])
  return {
    system, drafts: local?.drafts ?? [], projects: local?.projects ?? [], published: local?.published ?? [],
    reviews: reviews?.ok ? reviews.prs : [], offline: !reviews?.ok,
  }
}

/** Every draft, review and project in the systems a person can see. Null until the first read. */
export function useWork(whole: WholeCompany | null): AllWork | null {
  const { login, name } = useProfile()
  const [read, setRead] = useState(last)

  useEffect(() => {
    if (!whole) return
    let cancelled = false
    void Promise.all(whole.systems.map(readWork)).then(now => {
      last = now
      if (!cancelled) setRead(now)
    })
    return () => { cancelled = true }
  }, [whole])

  return useMemo(() => whole && read && login ? allWork(whole, read, { login, name }) : null, [whole, read, login, name])
}

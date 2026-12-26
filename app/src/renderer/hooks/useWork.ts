import { useEffect, useMemo, useState } from 'react'
import { allWork, type AllWork, type SystemWork } from '../utils/workItems'
import type { OpenSystem, WholeCompany } from './useEverySystem'
import { useProfile } from './useProfile'

// Kept between pages, like what's inside the systems, so going back to one shows something at once.
let last: SystemWork[] | null = null
export const forgetWork = (): void => { last = null }

const CHANGED = 'amp:work-changed'
/** Say that a draft was approved, sent back or published, so the pages that show work read it again. */
export const workChanged = (): void => { window.dispatchEvent(new Event(CHANGED)) }
export function onWorkChanged(read: () => void): () => void {
  window.addEventListener(CHANGED, read)
  return () => window.removeEventListener(CHANGED, read)
}

async function readWork(system: OpenSystem): Promise<SystemWork> {
  const before = last?.find(w => w.system.id === system.id)
  const [local, reviews] = await Promise.all([
    window.api.system.work(system.folder).catch(() => null),
    window.api.git.listPRs(system.folder).catch(() => null),
  ])
  return {
    system, drafts: local?.drafts ?? [], projects: local?.projects ?? [], published: local?.published ?? [],
    // The last ones it saw are better than none when GitHub doesn't answer.
    reviews: reviews?.ok ? reviews.prs : before?.reviews ?? [], offline: !reviews?.ok,
  }
}

/** Every draft, review and project in the systems a person can see. Null until the first read. */
export function useWork(whole: WholeCompany | null): AllWork | null {
  const { login, name } = useProfile()
  const [read, setRead] = useState(last)

  useEffect(() => {
    if (!whole) return
    let turn = 0
    const readAll = () => {
      const mine = ++turn
      void Promise.all(whole.systems.map(readWork)).then(now => {
        if (mine !== turn) return
        last = now
        setRead(now)
      })
    }
    readAll()
    const stop = onWorkChanged(readAll)
    return () => { turn = -1; stop() }
  }, [whole])

  return useMemo(() => whole && read && login ? allWork(whole, read, { login, name }) : null, [whole, read, login, name])
}

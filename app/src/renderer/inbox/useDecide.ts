import { useState } from 'react'
import type { DecideRequest, InboxItemDetail } from '../../shared/api/types'
import { useToast } from '../components/Toast'
import { serverChanged } from '../hooks/useServer'
import { logCrumb } from '../utils/breadcrumb'

/** Send one decision. The first one counts, so when someone else was faster it says who, and shows what they decided. */
export function useDecide(item: Pick<InboxItemDetail, 'id'>, onDecided: (said: string) => void) {
  const { showToast } = useToast()
  const [sending, setSending] = useState(false)

  const decide = async (decision: DecideRequest, said: string): Promise<boolean> => {
    if (sending) return false
    setSending(true)
    const answer = await window.api.server.ask('decide', item.id, decision)
    setSending(false)
    if (answer.ok) {
      logCrumb(`inbox: ${decision.action}`)
      onDecided(said)
    } else showToast(answer.error)
    if (answer.ok || answer.reason === 'already_decided' || answer.reason === 'conflict' || answer.reason === 'not_allowed') serverChanged()
    return answer.ok
  }
  return { decide, sending }
}

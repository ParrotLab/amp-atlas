import { useCallback } from 'react'
import { useToast } from '../components/Toast'
import { serverChanged } from '../hooks/useServer'

/** Read or unread is only a note to yourself. It never decides anything or takes something off the list. */
export function useMarkRead() {
  const { showToast } = useToast()
  return useCallback(async (id: string, read: boolean) => {
    const answer = await window.api.server.ask('markRead', id, read)
    if (answer.ok) serverChanged()
    else if (!read) showToast(answer.error)
  }, [showToast])
}

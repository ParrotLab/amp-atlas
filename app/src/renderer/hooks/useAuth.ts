import { useState, useEffect, useCallback } from 'react'

/** Fire on any auth change (e.g. sign out) so the connect gate re-checks immediately. */
export const AUTH_CHANGED_EVENT = 'amp:auth-changed'

export function useAuth() {
  const [status, setStatus] = useState<{ connected: boolean; everConnected: boolean } | null>(null)
  const [failed, setFailed] = useState<{ error: unknown } | null>(null)
  // Thrown while drawing, so the person sees it instead of a page that never comes.
  if (failed) throw failed.error

  const refresh = useCallback(async () => {
    try { setStatus(await window.api.auth.status()) } catch (error) { setFailed({ error }) }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  // Re-check when auth changes anywhere (sign out), so the app re-gates to Connect.
  useEffect(() => {
    const h = () => { void refresh() }
    window.addEventListener(AUTH_CHANGED_EVENT, h)
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, h)
  }, [refresh])

  return { status, refresh }
}

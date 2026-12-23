import { useState } from 'react'

/** Signing in with GitHub: ask for a code, open GitHub, and wait for the person to approve. */
export function useSignIn(onConnected: () => void) {
  const [device, setDevice] = useState<{ userCode: string; verificationUri: string } | null>(null)
  const [status, setStatus] = useState<'idle' | 'waiting' | 'error'>('idle')
  const [error, setError] = useState('')

  const start = async () => {
    setDevice(null); setStatus('waiting'); setError('')
    const d = await window.api.auth.startDeviceFlow()
    if (!d.ok || !d.deviceCode) { setStatus('error'); setError('Atlas couldn’t connect. Check your internet connection and try again.'); return }
    setDevice({ userCode: d.userCode!, verificationUri: d.verificationUri! })
    void navigator.clipboard.writeText(d.userCode!)
    window.open(d.verificationUri!)
    const r = await window.api.auth.pollToken(d.deviceCode, d.interval || 5)
    if (r.connected) { onConnected(); return }
    setDevice(null); setStatus('error')
    setError(r.error === 'access_denied' ? 'The sign-in was declined.' : 'The code expired. Try again.')
  }

  return { device, status, error, start }
}

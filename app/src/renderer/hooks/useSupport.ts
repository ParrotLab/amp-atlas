import { useToast } from '../components/Toast'
import { SUPPORT_FORM_URL, shouldOpenForm } from '../utils/support'

/** Ways to tell us what went wrong. */
export function useSupport() {
  const { showToast } = useToast()

  const copyLogs = async () => {
    const r = await window.api.diagnostics.recent()
    if (!r.ok) { showToast("Couldn't read logs."); return }
    if (!r.text.trim()) { showToast('No activity logged yet — the log fills as you use the app.'); return }
    await navigator.clipboard.writeText(r.text)
    showToast('Logs copied to clipboard.')
  }

  const revealLogs = () => { void window.api.diagnostics.reveal() }

  const report = async () => {
    const r = await window.api.diagnostics.recent()
    if (r.ok) await navigator.clipboard.writeText(r.text)
    if (shouldOpenForm(SUPPORT_FORM_URL)) window.open(SUPPORT_FORM_URL)
    else showToast('Logs copied. Paste them into your report.')
  }

  return { copyLogs, revealLogs, report }
}

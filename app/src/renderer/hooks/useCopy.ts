import { useToast } from '../components/Toast'

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}

/** Copy some text and say so. */
export function useCopy() {
  const { showToast } = useToast()
  return async (text: string, done: string) => { showToast(await copyText(text) ? done : 'Atlas couldn’t copy this. Try again.') }
}

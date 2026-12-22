import { AUTH_CHANGED_EVENT } from '../hooks/useAuth'
import { clearStoredName } from './userProfile'

/** Clears the token and the local name, then says so, which brings back the sign-in screen (see App.tsx). */
export async function signOut(): Promise<void> {
  await window.api.auth.signOut()
  clearStoredName()
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT))
}

import { useReviewCount } from './useNavigationData'
import { useProfile } from './useProfile'
import { useServer } from './useServer'

/** How many things wait on this person. Without a server, that's the drafts they were asked to review. */
export function useInboxCount(): number {
  const { login } = useProfile()
  const { value, failure } = useServer('inboxCount', [], 60_000)
  const reviews = useReviewCount(!value && failure ? login : '')
  return value?.needsMe ?? (failure ? reviews : 0)
}

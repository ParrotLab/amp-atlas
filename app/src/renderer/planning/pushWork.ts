import type { Role } from '../../shared/api/types'
import type { ReviewPlan } from '../../shared/company/review'

/** Plans, updates and tasks. Everything else, such as playbooks and reference guides, is always looked at first. */
export const isWork = (path: string): boolean => path.startsWith('work/') && !path.split('/').includes('..')

/**
 * Whether changes can go straight to the Live Version: an admin's or a manager's, when they're only about work files.
 * What a gate protects still waits for whoever the gate names, even in a work file. The server checks this again.
 */
export function canPush(role: Role, files: string[], plan: ReviewPlan | null): boolean {
  if (role === 'user' || !plan || !files.length || !files.every(isWork)) return false
  return !plan.approvals.some(a => a.gate && (role !== 'admin' || a.ask))
}

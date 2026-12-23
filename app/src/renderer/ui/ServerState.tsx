import Button from '../components/Button'
import type { Loaded } from '../hooks/useServer'
import { useCompanyNow } from '../hooks/useCompany'
import Card from './Card'
import './page.css'

/** What to show in place of something the server hasn't given yet: that it's loading, or why it can't. */
export function NoAnswerYet({ of: { failure, reload } }: { of: Pick<Loaded<unknown>, 'failure' | 'reload'> }) {
  const admin = useCompanyNow()?.membership.person.role === 'admin'
  if (!failure) return <p className="card-empty" role="status">Loading…</p>
  if (failure.reason === 'not_connected') return (
    <Card title="Not connected yet">
      <p className="card-empty">This shows up once {admin ? 'your company’s Atlas server is running and its address is in the company’s settings' : 'an admin connects Atlas to your company’s server'}.</p>
    </Card>
  )
  return (
    <div className="card server-problem" role="alert">
      <span>{failure.error}</span>
      <Button onClick={() => void reload()}>Try again</Button>
    </div>
  )
}

/** Above something that loaded earlier, when a newer one can't be had. */
export const MayBeOld = ({ of: { value, failure, reload } }: { of: Loaded<unknown> }) => value !== null && failure
  ? <p className="may-be-old" role="status">{failure.error} This may be out of date. <button type="button" className="quiet-link" onClick={() => void reload()}>Try again</button></p>
  : null

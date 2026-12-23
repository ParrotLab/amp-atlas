import { Navigate, useParams } from 'react-router-dom'
import { useCompanyNow } from '../hooks/useCompany'
import ActionLog from '../operations/ActionLog'
import CostPage from '../operations/CostPage'
import Jobs from '../operations/Jobs'
import Runs from '../operations/Runs'

/** Work the agents do, for managers and admins. The server checks who's asking too. */
export default function Operations() {
  const { tab } = useParams()
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  if (role === 'user') return <Navigate to="/" replace />
  if (tab === 'jobs') return <Jobs />
  if (tab === 'log') return <ActionLog />
  if (tab === 'cost' && role === 'admin') return <CostPage />
  return tab ? <Navigate to="/operations" replace /> : <Runs />
}

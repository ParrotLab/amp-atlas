import { useNavigate, useParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import DraftReview from '../inbox/DraftReview'
import { Page } from '../ui/Card'
import { Breadcrumbs } from '../ui/PageHeader'
import { getSystem } from '../utils/systemStore'

/** One draft on a page of its own, for the links that aren't in the inbox. */
export default function Review() {
  const { systemId = '', prNumber } = useParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const system = getSystem(systemId)
  if (!system) return null
  return (
    <Page>
      <Breadcrumbs items={[{ label: 'Inbox', to: '/inbox' }, { label: 'Review' }]} />
      <DraftReview
        key={`${systemId} ${prNumber}`}
        place={{ id: system.id, name: system.name, folder: system.folderPath }}
        number={Number(prNumber)}
        onDecided={said => { showToast(said); void navigate('/inbox') }}
      />
    </Page>
  )
}

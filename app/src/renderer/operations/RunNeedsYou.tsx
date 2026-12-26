import type { InboxItemDetail } from '../../shared/api/types'
import { useToast } from '../components/Toast'
import { IssueFix } from '../inbox/Issue'
import Card from '../ui/Card'

/** At the top of a failed run: the same choices as in the inbox, so nobody has to go back for them. */
export default function RunNeedsYou({ item, fixing }: { item: InboxItemDetail; fixing: boolean }) {
  const { showToast } = useToast()
  if (item.details.type !== 'agent_issue') return null
  return (
    <Card title={item.actions.length ? 'It needs you' : 'What happened next'}>
      <div className="detail"><IssueFix item={item} details={item.details} fixing={fixing} onStarted={showToast} onDecided={showToast} onRunPage /></div>
    </Card>
  )
}

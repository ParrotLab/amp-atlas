import { useNavigate } from 'react-router-dom'
import type { InboxItemDetail } from '../../shared/api/types'
import Button from '../components/Button'
import { useToast } from '../components/Toast'
import { IssueFix } from '../inbox/Issue'
import { useDecide } from '../inbox/useDecide'
import Card from '../ui/Card'

/** At the top of a failed run: the same choices as in the inbox, so nobody has to go back for them. */
export default function RunNeedsYou({ item, jobLink, fixing }: { item: InboxItemDetail; jobLink: string | null; fixing: boolean }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { decide, sending } = useDecide(item, showToast)
  if (item.details.type !== 'agent_issue') return null
  const open = item.actions.length > 0
  return (
    <Card title={open ? 'It needs you' : 'What happened next'}>
      <div className="detail">
        <IssueFix item={item} details={item.details} fixing={fixing} onStarted={showToast}>
          {open && jobLink && <Button onClick={() => void navigate(jobLink)}>Open the job</Button>}
          {item.actions.includes('resolve') && <span className="push"><Button disabled={sending} onClick={() => void decide({ action: 'resolve' }, 'Closed it.')}>Close, nothing more to do</Button></span>}
        </IssueFix>
      </div>
    </Card>
  )
}

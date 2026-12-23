import { Link } from 'react-router-dom'
import type { Run } from '../../shared/api/types'
import { useProfile } from '../hooks/useProfile'
import { useServer } from '../hooks/useServer'
import { endOf, KINDS, whoDid } from '../inbox/kinds'
import Pill from '../ui/Pill'
import { clockDay } from '../utils/clock'

/** Something a run put in the inbox: who it's assigned to, and who decided, what and when. */
export default function RunInboxItem({ item }: { item: Run['inboxItems'][number] }) {
  const me = useProfile().login
  // The run only has the title, so the people come with the item itself.
  const full = useServer('inboxItem', [item.id], item.status === 'open' ? 10_000 : undefined).value
  const people = full?.asked.map(p => p.login.toLowerCase() === me.toLowerCase() ? 'you' : p.name).join(', ')
  const did = full && whoDid(full, me)
  const ended = full && endOf(full)
  return (
    <Link className="row" to={`/inbox/${item.id}`}>
      <span className="row-text">
        <b>{item.title}</b>
        <small>{KINDS[item.type].label}{people && `, assigned to ${people}`}</small>
        {did && <small>{did}, {clockDay(full.decision!.at)}</small>}
        {full?.decision?.text && <small className="run-note">“{full.decision.text}”</small>}
      </span>
      {(full ?? item).status === 'open' ? <Pill tone="info">Waiting</Pill> : ended && <Pill tone={ended.tone}>{ended.label}</Pill>}
    </Link>
  )
}

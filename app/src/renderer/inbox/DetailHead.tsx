import type { ReactNode } from 'react'
import type { InboxItem, InboxType } from '../../shared/api/types'
import Pill from '../ui/Pill'
import { due } from '../utils/clock'
import { KINDS } from './kinds'
import { useMarkRead } from './useMarkRead'

/** What kind of thing this is, when it came in, and who or what it's from. */
export default function DetailHead({ type, title, when, dueAt, item, children }: { type: InboxType; title: string; when: string; dueAt?: string | null; item?: Pick<InboxItem, 'id' | 'read'> | null; children: ReactNode }) {
  const deadline = dueAt ? due(dueAt) : null
  const markRead = useMarkRead()
  return (
    <header className="detail-head">
      <p><Pill tone={KINDS[type].tone}>{KINDS[type].label}</Pill><span>{when}</span>{deadline && <span className={deadline.late ? 'late' : ''}>{deadline.text}</span>}
        {item?.read !== undefined && <button type="button" className="quiet-link read-toggle" onClick={() => void markRead(item.id, !item.read)}>{item.read ? 'Mark as unread' : 'Mark as read'}</button>}
      </p>
      <h1>{title}</h1>
      {children}
    </header>
  )
}

import type { ReactNode } from 'react'
import type { InboxType } from '../../shared/api/types'
import Pill from '../ui/Pill'
import { due } from '../utils/clock'
import { KINDS } from './kinds'

/** What kind of thing this is, when it came in, and who or what it's from. */
export default function DetailHead({ type, title, when, dueAt, children }: { type: InboxType; title: string; when: string; dueAt?: string | null; children: ReactNode }) {
  const deadline = dueAt ? due(dueAt) : null
  return (
    <header className="detail-head">
      <p><Pill tone={KINDS[type].tone}>{KINDS[type].label}</Pill><span>{when}</span>{deadline && <span className={deadline.late ? 'late' : ''}>{deadline.text}</span>}</p>
      <h1>{title}</h1>
      <div className="detail-from">{children}</div>
    </header>
  )
}

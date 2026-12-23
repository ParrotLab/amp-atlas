import type { ReactNode } from 'react'
import './ui.css'

export type PillTone = 'neutral' | 'brand' | 'good' | 'warning' | 'bad' | 'info' | 'gate'

/** A short status, such as "In review" or "Stalled". */
export default function Pill({ tone = 'neutral', children }: { tone?: PillTone; children: ReactNode }) {
  return <span className={`at-pill tone-${tone}`}>{children}</span>
}

/** One property of a file, shown under its title: a quiet name and its value. */
export function PropertyChip({ name, children }: { name: string; children: ReactNode }) {
  return <span className="at-chip"><span className="at-chip-name">{name}</span>{children}</span>
}

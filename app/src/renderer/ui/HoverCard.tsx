import { ReactNode, useEffect, useId, useRef, useState } from 'react'
import './ui.css'

interface HoverCardProps {
  /** What the card is about, shown beside its shape. */
  title: string
  shape?: ReactNode
  /** Sits at the right of the title: a pill or a role. */
  aside?: ReactNode
  /** The card's lines. */
  children?: ReactNode
  /** What the user points at. */
  trigger: ReactNode
}

const OPEN_AFTER = 250
const CLOSE_AFTER = 120   // long enough to move the pointer from the trigger onto the card

/** Point at something, or reach it with the keyboard, to see what it is. Escape closes the card. */
export default function HoverCard({ title, shape, aside, children, trigger }: HoverCardProps) {
  const [open, setOpen] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const id = useId()

  const change = (next: boolean, after: number) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOpen(next), after)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  return (
    <span
      className="at-hover"
      tabIndex={0}
      aria-describedby={open ? id : undefined}
      onMouseEnter={() => change(true, OPEN_AFTER)}
      onMouseLeave={() => change(false, CLOSE_AFTER)}
      onFocus={() => change(true, 0)}
      onBlur={() => change(false, 0)}
      onKeyDown={e => { if (e.key === 'Escape') change(false, 0) }}
    >
      {trigger}
      {open && (
        <span className="at-hover-card" role="tooltip" id={id}>
          <span className="at-hover-head">{shape}<b>{title}</b>{aside}</span>
          {children}
        </span>
      )}
    </span>
  )
}

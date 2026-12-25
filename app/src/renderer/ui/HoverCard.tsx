import { cloneElement, isValidElement, ReactElement, ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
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
  /**
   * How the keyboard gets to it. “self” makes the trigger a stop of its own. “link” is for a trigger that's already
   * a link. “none” is for one that already says everything to a screen reader.
   */
  reach?: 'self' | 'link' | 'none'
}

const OPEN_AFTER = 250
const CLOSE_AFTER = 120   // long enough to move the pointer from the trigger onto the card
const GAP = 8
const EDGE = 12

/** Point at something, or reach it with the keyboard, to see what it is. Escape closes the card. */
export default function HoverCard({ title, shape, aside, children, trigger, reach = 'self' }: HoverCardProps) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const anchor = useRef<HTMLSpanElement>(null)
  const card = useRef<HTMLSpanElement>(null)
  const id = useId()

  const change = (next: boolean, after: number) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => { setOpen(next); if (!next) setAt(null) }, after)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  // The card sits over the page, so a table or a short card can't cut it off.
  useLayoutEffect(() => {
    if (!open) return
    const from = anchor.current!.getBoundingClientRect()
    const { width, height } = card.current!.getBoundingClientRect()
    const below = from.bottom + GAP
    setAt({
      left: Math.max(EDGE, Math.min(from.left, window.innerWidth - width - EDGE)),
      top: below + height > window.innerHeight - EDGE && from.top - GAP - height > EDGE ? from.top - GAP - height : below,
    })
    const close = () => { setOpen(false); setAt(null) }
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  const describedBy = open ? id : undefined
  return (
    <span
      ref={anchor}
      className="at-hover"
      tabIndex={reach === 'self' ? 0 : undefined}
      aria-describedby={reach === 'self' ? describedBy : undefined}
      onMouseEnter={() => change(true, OPEN_AFTER)}
      onMouseLeave={() => change(false, CLOSE_AFTER)}
      onFocus={() => change(true, 0)}
      onBlur={() => change(false, 0)}
      onKeyDown={e => { if (e.key === 'Escape') change(false, 0) }}
    >
      {reach === 'link' && isValidElement(trigger) ? cloneElement(trigger as ReactElement<{ 'aria-describedby'?: string }>, { 'aria-describedby': describedBy }) : trigger}
      {open && createPortal(
        // A click on the card isn't a click on the row it's about.
        <span ref={card} className="at-hover-card" role="tooltip" id={id} style={at ?? { visibility: 'hidden' }} onClick={e => e.stopPropagation()}>
          <span className="at-hover-head">{shape}<b>{title}</b>{aside}</span>
          {children}
        </span>,
        document.body,
      )}
    </span>
  )
}

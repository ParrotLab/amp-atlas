import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronDownIcon } from '../components/SystemIcons'
import './ChoiceButton.css'

export interface Choice {
  label: string
  /** What happens, and what doesn't. */
  about: string
  onChoose: () => void
  /** It can't be chosen now. `about` says why. */
  off?: boolean
  /** Puts a line above it, for something of another kind. */
  apart?: boolean
}

/** One button for the usual choice, with a menu that explains every choice, the usual one too. */
export default function ChoiceButton({ choices, disabled }: { choices: Choice[]; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const caret = useRef<HTMLButtonElement>(null)
  const id = useId()
  const usual = choices.find(c => !c.off)
  const items = () => [...box.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not(:disabled)') ?? []]

  useEffect(() => {
    if (!open) return
    items()[0]?.focus()
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  if (!usual) return null
  const choose = (c: Choice) => { setOpen(false); c.onChoose() }
  const onKey = (e: KeyboardEvent) => {
    if (!open) return
    const all = items()
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') { setOpen(false); caret.current?.focus() }
    else if (e.key === 'ArrowDown') all[(at + 1) % all.length]?.focus()
    else if (e.key === 'ArrowUp') all[(at - 1 + all.length) % all.length]?.focus()
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  return (
    <div className="choice" ref={box} onKeyDown={onKey}>
      <button type="button" className="btn btn-primary btn-md" disabled={disabled} onClick={() => choose(usual)}>{usual.label}</button>
      <button ref={caret} type="button" className="btn btn-primary btn-md choice-more" aria-label="More choices" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} disabled={disabled} onClick={() => setOpen(!open)}><ChevronDownIcon size={15} /></button>
      {open && (
        <div className="choice-menu" role="menu" id={id} aria-label="Choices">
          {choices.map(c => (
            <button key={c.label} type="button" role="menuitem" aria-label={c.label} className={c.apart ? 'apart' : undefined} disabled={c.off} onClick={() => choose(c)}><b>{c.label}</b><small>{c.about}</small></button>
          ))}
        </div>
      )}
    </div>
  )
}

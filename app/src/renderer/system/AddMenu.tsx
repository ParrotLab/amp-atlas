import { useEffect, useRef, useState } from 'react'
import { FilePlusIcon } from '../components/SystemIcons'
import type { NewItemKind } from '../utils/newItem'
import './NewItemDialog.css'

interface AddMenuProps {
  onNewItem: (kind: NewItemKind) => void
  onNewFile: () => void
}

/** The button for adding something to a system. */
export default function AddMenu({ onNewItem, onNewFile }: AddMenuProps) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const choose = (run: () => void) => () => { setOpen(false); run() }
  return (
    <div className="add-menu" ref={box}>
      <button className="tree-tool-btn" title="Add something new" aria-label="Add something new" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}><FilePlusIcon size={17} /></button>
      {open && (
        <div className="add-menu-list" role="menu">
          <button role="menuitem" onClick={choose(() => onNewItem('playbook'))}>Playbook</button>
          <button role="menuitem" onClick={choose(() => onNewItem('sop'))}>SOP</button>
          <button role="menuitem" onClick={choose(() => onNewItem('project'))}>Project</button>
          <button role="menuitem" onClick={choose(onNewFile)}>Blank file</button>
        </div>
      )}
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { ArrangeIcon } from '../components/SystemIcons'
import { type Arrangement, setFileListSetting, useFileListSetting } from '../utils/fileListSetting'
import './FileList.css'

const CHOICES: { value: Arrangement; label: string; short: string; detail: string }[] = [
  { value: 'folders', label: 'Folders', short: 'Folders', detail: 'Exactly as they are stored. No grouping.' },
  { value: 'sections', label: 'Sections, nested by sub-system', short: 'Sections', detail: 'Instructions, Playbooks, Agents and so on, with playbooks split by sub-system.' },
  { value: 'sub-systems', label: 'By sub-system', short: 'Grouped by sub-system', detail: 'Each sub-system holds its own readme, agents, playbooks, reference and work.' },
]
export const arrangementName = (value: Arrangement): string => CHOICES.find(c => c.value === value)!.short

/** The choices themselves, used here and in Settings. */
export function FileListChoices() {
  const setting = useFileListSetting()
  return (
    <>
      <div role="radiogroup" aria-label="Arrange files">
        {CHOICES.map(c => (
          <label key={c.value} className={`arrange-choice ${setting.arrangement === c.value ? 'chosen' : ''}`}>
            <input type="radio" name="arrangement" checked={setting.arrangement === c.value} onChange={() => setFileListSetting({ arrangement: c.value })} />
            <span><b>{c.label}</b><small>{c.detail}</small></span>
          </label>
        ))}
      </div>
      <label className="arrange-toggle">
        <span>Friendly names{setting.arrangement === 'folders' && <small>Not used with Folders</small>}</span>
        <input type="checkbox" checked={setting.friendlyNames} disabled={setting.arrangement === 'folders'} onChange={e => setFileListSetting({ friendlyNames: e.target.checked })} />
      </label>
      <label className="arrange-toggle">
        <span>Show file extensions</span>
        <input type="checkbox" checked={setting.showExtensions} onChange={e => setFileListSetting({ showExtensions: e.target.checked })} />
      </label>
    </>
  )
}

/** The button that opens the choices for how files are listed. */
export default function ArrangeFiles() {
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

  return (
    <div className="arrange" ref={box}>
      <button className={`tree-tool-btn ${open ? 'on' : ''}`} title="Arrange files" aria-label="Arrange files" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <ArrangeIcon size={17} />
      </button>
      {open && (
        <div className="arrange-menu">
          <div className="arrange-title">Arrange files</div>
          <FileListChoices />
          <div className="arrange-note">Only changes what you see. The files stay where they are.</div>
        </div>
      )}
    </div>
  )
}

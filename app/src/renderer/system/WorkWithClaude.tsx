import { useState } from 'react'
import { ChevronDownIcon } from '../components/SystemIcons'
import { useToast } from '../components/Toast'
import { useAskClaude } from './useAskClaude'
import './WorkWithClaude.css'

interface WorkWithClaudeProps {
  /** The draft's folder. */
  folder: string
  /** The open file, by its path in the system, so Claude starts on the right one. */
  file?: string
  /** Write what was just typed, so Claude sees it. */
  flush: () => Promise<void>
}

/** Open this draft in the person's own Claude. What Claude changes shows up in the draft. */
export default function WorkWithClaude({ folder, file, flush }: WorkWithClaudeProps) {
  const { showToast } = useToast()
  const ask = useAskClaude()
  const [open, setOpen] = useState(false)

  const start = async (which: 'desktop' | 'terminal') => {
    setOpen(false)
    await flush()
    await ask(folder, which, file ? `Help me change ${file}: ` : '')
  }
  const showFolder = async () => {
    setOpen(false)
    await flush()
    const r = await window.api.claude.showFolder(folder)
    if (!r.ok) showToast(r.error ?? 'The folder didn’t open. Try again.')
  }

  return (
    <div className="with-claude" onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
      <button className="btn btn-outline btn-sm" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        Work with Claude <ChevronDownIcon size={13} />
      </button>
      {open && (
        <>
          <div className="with-claude-overlay" onClick={() => setOpen(false)} />
          <div className="with-claude-menu" role="menu">
            <button role="menuitem" onClick={() => start('desktop')}><b>Claude app</b><small>Opens this draft in the app on your computer</small></button>
            <button role="menuitem" onClick={() => start('terminal')}><b>Claude Code</b><small>Opens this draft in a terminal window</small></button>
            <button role="menuitem" onClick={showFolder}><b>Show the folder</b><small>To use it with something else</small></button>
          </div>
        </>
      )}
    </div>
  )
}

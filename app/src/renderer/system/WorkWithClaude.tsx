import { useState } from 'react'
import { ChevronDownIcon } from '../components/SystemIcons'
import { useToast } from '../components/Toast'
import { GET_CLAUDE_URL } from '../utils/claude'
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
  const [open, setOpen] = useState(false)

  const start = async (which: 'desktop' | 'terminal') => {
    setOpen(false)
    await flush()
    const r = await window.api.claude.open(folder, which, file ? `Help me change ${file}: ` : '')
    if (r.ok) showToast('Opening Claude. It may ask you to confirm the folder first.')
    else if (r.missing && which === 'desktop') showToast('The Claude app isn’t on this computer yet.', { label: 'Get Claude', onClick: () => { window.open(GET_CLAUDE_URL) } })
    else if (r.missing) showToast('Claude Code isn’t ready on this computer. Open it once, send it a message, then try again.')
    else showToast(r.error ?? 'Claude didn’t open. Try again.')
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

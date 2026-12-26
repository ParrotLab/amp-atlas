import { useState, useEffect, useRef, type ReactNode } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import { editorExtensions } from '../utils/markdownSerializer'
import { applyMarkdownEscapeFix } from '../utils/editorKeymap'
import { keepOriginal } from '../utils/keepOriginal'
import { toEditorMarkdown } from '../utils/placeholders'
import { useFileWatchers } from '../hooks/useFileWatchers'
import { EyeIcon } from './SystemIcons'
import EditorBubbleMenu, { type SelectionAction } from './EditorBubbleMenu'
import EditorLinkMenu from './EditorLinkMenu'
import { SlashCommand } from './slashCommand'
import './FileViewer.css'

interface FileViewerProps {
  filePath: string | undefined
  rootPath?: string
  readOnly?: boolean
  body: string
  onBodyChange: (markdown: string) => void
  focusMode?: boolean
  /** The file changed somewhere else while it was being edited here. `both` is null when only one can stay. */
  clash?: { both: string | null } | null
  onSettleClash?: (keep: 'theirs' | 'mine' | 'both') => void
  saveError?: string
  onSaveAgain?: () => void
  /** The file's name and details, shown above the text. */
  header?: ReactNode
  /** What else people can do with text they select, while reading too. */
  selectionActions?: SelectionAction[]
}

export default function FileViewer({
  filePath, rootPath, readOnly, body, onBodyChange, focusMode,
  clash, onSettleClash, saveError, onSaveAgain, header, selectionActions,
}: FileViewerProps) {
  const [tableMenu, setTableMenu] = useState<{ x: number; y: number } | null>(null)

  // Only meaningful while editing a Draft — never on the read-only Live Version (nothing to
  // coordinate there, and it can't publish). Passing !readOnly also skips the GitHub call on Live.
  const watchers = useFileWatchers(filePath, rootPath ?? '', !readOnly)
  const [dismissedFile, setDismissedFile] = useState<string>('')
  const showWatchers = !readOnly && watchers.length > 0 && dismissedFile !== filePath

  // The file's text as loaded, and how the editor writes that same text. The difference between the two
  // is formatting the editor would lose, so edits are saved on top of the loaded text.
  const loaded = useRef({ original: '', before: '' })
  // Edits sent up through onBodyChange that haven't come back down as `body` yet.
  const latest = useRef('')
  const sent = useRef<string[]>([])

  const editor = useEditor({
    extensions: [...editorExtensions(), SlashCommand],
    editable: !readOnly,
    content: '',
    editorProps: {
      // ⌘/Ctrl-click a link to open it in the browser (plain click keeps editing).
      handleClick(view, pos, event) {
        if (!(event.metaKey || event.ctrlKey)) return false
        const href = view.state.doc.resolve(pos).marks().find(m => m.type.name === 'link')?.attrs.href as string | undefined
        if (href) { window.open(href, '_blank'); return true }
        return false
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (readOnly) return
      const next = keepOriginal(loaded.current.original, loaded.current.before, ed.getMarkdown())
      if (next === latest.current) return
      latest.current = next
      sent.current.push(next)
      onBodyChange(next)
    },
  })

  // emitUpdate:false — like setContent, setEditable emits onUpdate by default in TipTap v3,
  // which would fire onBodyChange (a spurious write) whenever the editor remounts or readOnly flips.
  useEffect(() => { if (editor && !editor.isDestroyed) editor.setEditable(!readOnly, false) }, [readOnly, editor])

  // Sync the editor when the loaded body changes (file switch, discard, branch switch).
  // emitUpdate:false is critical — TipTap v3's setContent emits onUpdate by default, so
  // loading a file would fire onBodyChange and write a re-serialized copy to disk,
  // marking every file "modified" the moment it's opened.
  useEffect(() => {
    // When a page is slow to appear, TipTap replaces the editor first. Then this runs again with the new one.
    if (!editor || editor.isDestroyed) return
    // One of our own edits coming back down. Loading it again would move the cursor, or undo what was
    // typed since.
    const own = sent.current.indexOf(body)
    if (own >= 0) { sent.current.splice(0, own + 1); return }
    sent.current = []
    latest.current = body
    applyMarkdownEscapeFix(editor)   // onCreate may not have run yet, and `before` must match later output
    editor.commands.setContent(toEditorMarkdown(body), { contentType: 'markdown', emitUpdate: false })
    loaded.current = { original: body, before: editor.getMarkdown() }
  }, [body, editor])

  if (!filePath) {
    return (
      <div className="file-viewer">
        <div className="file-viewer-empty">Select a file to view its contents</div>
      </div>
    )
  }

  // Right-click inside a table → open the table editing menu (targets the clicked cell).
  const handleTableContextMenu = (e: React.MouseEvent) => {
    if (!editor || readOnly) return
    if (!(e.target as HTMLElement).closest('.tiptap')) return
    const pos = editor.view.posAtCoords({ left: e.clientX, top: e.clientY })
    if (!pos) return
    editor.commands.setTextSelection(pos.pos)
    if (editor.isActive('table')) {
      e.preventDefault()
      setTableMenu({ x: Math.min(e.clientX, window.innerWidth - 200), y: e.clientY })
    }
  }
  const tableCmd = (run: () => void) => { run(); setTableMenu(null) }

  return (
    <div className={`file-viewer ${focusMode ? 'focus' : ''}`}>
      <div className="file-viewer-content" onContextMenu={handleTableContextMenu}>
        {clash && (
          <div className="file-updated-banner" role="alert">
            <span>{clash.both !== null
              ? 'This file also changed somewhere else, such as in Claude. The two changes fit together.'
              : 'This file also changed somewhere else, in the same place you were typing. Only one version can stay.'}</span>
            <div className="file-updated-actions">
              {clash.both !== null && <button onClick={() => onSettleClash?.('both')}>Keep both</button>}
              <button className={clash.both !== null ? 'ghost' : ''} onClick={() => onSettleClash?.('mine')}>Keep mine</button>
              <button className="ghost" onClick={() => onSettleClash?.('theirs')}>Use the other one</button>
            </div>
          </div>
        )}
        {saveError && (
          <div className="file-updated-banner" role="alert">
            <span><strong>This isn’t saved yet.</strong> {saveError}</span>
            <div className="file-updated-actions"><button onClick={onSaveAgain}>Save again</button></div>
          </div>
        )}
        {showWatchers && (
          <div className="file-watchers-banner">
            <span className="file-watchers-eye"><EyeIcon size={16} /></span>
            <span>
              {watchers.length === 1 ? (
                <>
                  Heads up — <strong>{watchers[0].author}</strong> is also editing this file in a draft
                  that’s in review{watchers[0].title ? <> (“{watchers[0].title}”)</> : null}. Check with
                  them before you publish so your versions don’t overwrite each other.
                </>
              ) : (
                <>
                  Heads up — <strong>{watchers[0].author}</strong> and{' '}
                  <strong>{watchers.length - 1} {watchers.length - 1 === 1 ? 'other' : 'others'}</strong>{' '}
                  are also editing this file in drafts that are in review. Check with them before you
                  publish so your versions don’t overwrite each other.
                </>
              )}
            </span>
            <button className="ghost" onClick={() => setDismissedFile(filePath || '')}>Dismiss</button>
          </div>
        )}
        {header}
        {editor && (!readOnly || !!selectionActions?.length) && <EditorBubbleMenu editor={editor} actions={selectionActions} />}
        {editor && !readOnly && <EditorLinkMenu editor={editor} />}
        <EditorContent editor={editor} className="file-viewer-body" />
        {tableMenu && editor && (
          <>
            <div className="tcm-overlay" onClick={() => setTableMenu(null)} onContextMenu={e => { e.preventDefault(); setTableMenu(null) }} />
            <div className="tcm" style={{ left: tableMenu.x, top: tableMenu.y }}>
              <button className="tcm-item" onClick={() => tableCmd(() => editor.chain().focus().addColumnBefore().run())}>Insert column left</button>
              <button className="tcm-item" onClick={() => tableCmd(() => editor.chain().focus().addColumnAfter().run())}>Insert column right</button>
              <button className="tcm-item" onClick={() => tableCmd(() => editor.chain().focus().addRowBefore().run())}>Insert row above</button>
              <button className="tcm-item" onClick={() => tableCmd(() => editor.chain().focus().addRowAfter().run())}>Insert row below</button>
              <div className="tcm-sep" />
              <button className="tcm-item" onClick={() => tableCmd(() => editor.chain().focus().toggleHeaderRow().run())}>Toggle header row</button>
              <div className="tcm-sep" />
              <button className="tcm-item danger" onClick={() => tableCmd(() => editor.chain().focus().deleteColumn().run())}>Delete column</button>
              <button className="tcm-item danger" onClick={() => tableCmd(() => editor.chain().focus().deleteRow().run())}>Delete row</button>
              <button className="tcm-item danger" onClick={() => tableCmd(() => editor.chain().focus().deleteTable().run())}>Delete table</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

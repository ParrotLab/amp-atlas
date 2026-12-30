import { useEffect } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import { editorExtensions } from '../utils/markdownSerializer'

/** Markdown as formatted text that can only be read. Web links open in the browser, and `onFile` opens a link to another file. */
export default function Markdown({ text, onFile }: { text: string; onFile?: (link: string) => void }) {
  const editor = useEditor({ extensions: editorExtensions(), editable: false, content: text, contentType: 'markdown' })
  // TipTap replaces an editor whose page was slow to appear. Then this runs again with the new one.
  useEffect(() => { if (editor && !editor.isDestroyed) editor.commands.setContent(text, { contentType: 'markdown' }) }, [editor, text])
  return (
    <div onClick={e => {
      const link = (e.target as HTMLElement).closest('a')
      if (!link) return
      e.preventDefault()
      const written = link.getAttribute('href') ?? ''
      if (/^(https?:|mailto:)/i.test(written)) window.open(link.href)
      else if (written && !written.startsWith('#')) onFile?.(written)
    }}>
      <EditorContent editor={editor} className="markdown-text" />
    </div>
  )
}

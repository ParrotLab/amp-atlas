import { useEffect } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import { editorExtensions } from '../utils/markdownSerializer'

/** Markdown as formatted text that can only be read. Links open in the browser. */
export default function Markdown({ text }: { text: string }) {
  const editor = useEditor({ extensions: editorExtensions(), editable: false, content: text, contentType: 'markdown' })
  useEffect(() => { editor?.commands.setContent(text, { contentType: 'markdown' }) }, [editor, text])
  return (
    <div onClick={e => {
      const link = (e.target as HTMLElement).closest('a')
      if (!link) return
      e.preventDefault()
      window.open(link.href)
    }}>
      <EditorContent editor={editor} className="markdown-text" />
    </div>
  )
}

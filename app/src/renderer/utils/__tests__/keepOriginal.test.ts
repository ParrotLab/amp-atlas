import { describe, it, expect } from 'vitest'
import { Editor } from '@tiptap/core'
import { editorExtensions } from '../markdownSerializer'
import { applyMarkdownEscapeFix } from '../editorKeymap'
import { keepOriginal } from '../keepOriginal'
import { showPlaceholders, toEditorMarkdown } from '../placeholders'
import { composeDocument, parseDocument } from '../fileDocument'

/** Open `file` in a real editor, change it, and return what Atlas would save. */
function edit(file: string, change: (editor: Editor, at: (text: string) => number) => void): string {
  const editor = new Editor({ extensions: editorExtensions(), content: toEditorMarkdown(file), contentType: 'markdown' })
  applyMarkdownEscapeFix(editor)
  const before = editor.getMarkdown()
  change(editor, text => {
    let found = -1
    editor.state.doc.descendants((node, pos) => { if (found < 0 && node.isText && node.text!.includes(text)) found = pos + node.text!.indexOf(text) })
    if (found < 0) throw new Error(`"${text}" isn't shown in the editor`)
    return found
  })
  const saved = keepOriginal(file, before, editor.getMarkdown())
  editor.destroy()
  return saved
}

const FILE = `# Refund playbook
**Owner:** Riley
**Status:** _draft_
<!-- guidance: keep this short -->

## Steps
- Open the ticket for <customer-name>.
- Check https://example.com/orders
* Reply within a day

| Tier | Limit |
|---|---|
| Basic | $50 |
| Plus | $200, or ask a manager first |

This paragraph was wrapped
by the tool that wrote it.
\`\`\`
run <order-id>
\`\`\`
## Notes
Done.
`

describe('keepOriginal', () => {
  it('changes only the words that were edited', () => {
    const cases: [string, string, string][] = [
      ['Riley', 'Sam ', 'heading block'], ['Open the ticket', 'First, ', 'line with a placeholder'],
      ['Basic', 'New ', 'table'], ['wrapped', 'hard ', 'wrapped paragraph'], ['Done', 'All ', 'last line'],
      ['order-id', 'my-', 'code'], ['Check', 'Then ', 'line with a link'],
    ]
    for (const [at, added, where] of cases) {
      expect(edit(FILE, (e, find) => e.commands.insertContentAt(find(at), added)), where).toBe(FILE.replace(at, added + at))
    }
  })

  it('returns the file untouched when an edit is undone', () => {
    expect(edit(FILE, (e, find) => { e.commands.insertContentAt(find('Riley'), 'x'); e.commands.undo() })).toBe(FILE)
  })

  it('keeps the edited table once', () => {
    const saved = edit(FILE, (e, find) => e.commands.insertContentAt(find('Basic'), 'A much longer name than before '))
    expect(saved.match(/Plus/g)).toHaveLength(1)
    expect(saved).toContain('|---|---|\n| A much longer name than before Basic | $50 |\n')
  })

  it('removes a line that was deleted, and nothing else', () => {
    const saved = edit(FILE, (e, find) => {
      const $pos = e.state.doc.resolve(find('Done'))
      e.commands.deleteRange({ from: $pos.before(1), to: $pos.after(1) })
    })
    expect(saved.trimEnd()).toBe(FILE.replace('Done.\n', '').trimEnd())
  })

  it('removes a table without repeating what comes after it', () => {
    const file = '# A\n\n| x | y |\n|---|---|\n\n<!-- note -->\n\n## B\n\n| x | y |\n|---|---|\n'
    const saved = edit(file, e => {
      const table = e.state.doc.child(0).nodeSize
      e.commands.deleteRange({ from: table, to: table + e.state.doc.child(1).nodeSize })
    })
    expect(saved.match(/## B/g)).toHaveLength(1)
    expect(saved.match(/\| x \| y \|/g)).toHaveLength(1)
  })

  it('gives a new paragraph room, even where the original had no blank line', () => {
    expect(keepOriginal('- a\n- b\n## H\n', '- a\n- b\n\n## H', '- a\n- b\n\nnew\n\n## H')).toBe('- a\n- b\n\nnew\n\n## H\n')
  })
})

describe('files from Google Docs', () => {
  it('can edit an address that is its own link', () => {
    const file = 'See [https://example.com/orders](https://example.com/orders) today\n'
    expect(edit(file, (e, at) => e.view.dispatch(e.state.tr.insertText('new-', at('orders'))))).toBe('See [https://example.com/new-orders](https://example.com/orders) today\n')
    expect(edit('See https://example.com/orders today\n', (e, at) => e.view.dispatch(e.state.tr.insertText('ish', at('today') + 5)))).toBe('See https://example.com/orders todayish\n')
  })

  it('can edit a list with a hard space at the end of a line', () => {
    const file = '- [First](https://example.com)\n\t- Share it.\u00a0\n- Second\n'
    expect(edit(file, (e, at) => e.view.dispatch(e.state.tr.insertText('ly', at('First') + 5)))).toBe(file.replace('First', 'Firstly'))
  })
})

describe('showPlaceholders', () => {
  it('shows placeholders but leaves HTML, links, comments and code alone', () => {
    expect(showPlaceholders('Hi <first-name>, see `<id>`')).toBe('Hi \\<first-name>, see `<id>`')
    for (const same of ['a<br>b', '<https://example.com>', '<hi@example.com>', '<!-- note -->', '```\n<id>\n```', 'a < b > c']) {
      expect(showPlaceholders(same)).toBe(same)
    }
  })
})

describe('frontmatter', () => {
  const file = '---\nname: "Refunds"\n# who runs it\ndescription: >-\n  Handle a refund\n  from start to end.\ntags: [a, b]\n---\n\nBody\n'

  it('stays as written when only the text changes', () => {
    const { data, body, head } = parseDocument(file)
    expect(composeDocument(data, body, head)).toBe(file)
  })

  it('rewrites only the property that changed', () => {
    const { data, body, head } = parseDocument(file)
    const saved = composeDocument({ ...data, name: 'Returns' }, body, head)
    expect(parseDocument(saved).data).toEqual({ ...data, name: 'Returns' })
    expect(saved).toContain('# who runs it\ndescription: >-\n  Handle a refund\n  from start to end.\ntags: [a, b]\n')
  })
})

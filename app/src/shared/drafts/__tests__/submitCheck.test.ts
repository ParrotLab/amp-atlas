import { describe, expect, it } from 'vitest'
import { checkFiles, linkedFiles, type ChangedFile } from '../submitCheck'

const FILES: Record<string, string> = {
  'readmes/guide.md': '[a](../README.md) [b](./tips.md#part) [c](missing.md) [d](https://example.com) [e](#here) [f](../../outside.md)\n```\n[g](nope.md)\n```\n`[h](nope.md)`',
  'README.md': '# Hi', 'readmes/tips.md': '---\ndescription: one: two\n---\n',
  '.claude/skills/helper/SKILL.md': '---\nname: helper\n---\n', '.claude/skills/desk__greet-playbook/SKILL.md': '---\nname: x\n---\n',
}
const run = (files: ChangedFile[]) => Object.fromEntries(checkFiles(files, (f) => FILES[f] ?? null, (f) => f in FILES).map((c) => [c.about, c.problems.map((p) => p.file)]))

describe('looking over a draft', () => {
  it('follows links from the document’s own folder, and only inside the system', () => {
    expect(linkedFiles('readmes/guide.md', FILES['readmes/guide.md'])).toEqual(['README.md', 'readmes/tips.md', 'readmes/missing.md'])
    expect(linkedFiles('a.md', '[x](<two words.md>) [y](two%20words.md "Title") [z]({{link}})')).toEqual(['two words.md'])
  })
  it('says which files have something to fix', () => {
    const files = Object.keys(FILES).map((path) => ({ path, change: 'added' as const }))
    expect(run(files)).toEqual({
      'Properties can be read': ['readmes/tips.md'], 'Links lead somewhere': ['readmes/guide.md'], 'New playbooks are named the usual way': ['.claude/skills/helper/SKILL.md'],
    })
  })
  it('leaves old names and removed files alone', () => {
    expect(Object.values(run([{ path: '.claude/skills/helper/SKILL.md', change: 'changed' }, { path: 'readmes/guide.md', change: 'removed' }])).flat()).toEqual([])
  })
})

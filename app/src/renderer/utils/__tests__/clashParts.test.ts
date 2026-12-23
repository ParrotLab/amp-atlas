import { describe, expect, it } from 'vitest'
import type { ClashFile } from '../../../shared/drafts/liveUpdate'
import { joinParts, readParts, type ClashPart } from '../clashParts'

const file = (before: string | null, published: string, yours: string): ClashFile =>
  ({ path: 'a.md', before, published, yours, isText: true, publishedBy: 'Casey', publishedAt: '' })
const parts = (f: ClashFile) => readParts(f).filter((p): p is ClashPart => typeof p !== 'string')

const BEFORE = '# Welcome\n\nIntro.\n\n## Tone\n\nKeep it short and warm.\n\nLast line.\n'

describe('readParts', () => {
  it('asks only about the paragraph both changed, and keeps the other edits from each side', () => {
    const f = file(BEFORE,
      BEFORE.replace('Intro.', 'New intro.').replace('short', 'brief'),
      BEFORE.replace('Last line.', 'New last line.').replace('short', 'quick'))
    const [part, ...rest] = parts(f)
    expect(rest).toEqual([])
    expect(part).toMatchObject({ published: 'Keep it brief and warm.\n', yours: 'Keep it quick and warm.\n', under: 'Tone', both: null })
    expect(joinParts(readParts(f), [part.yours])).toBe(
      BEFORE.replace('Intro.', 'New intro.').replace('short', 'quick').replace('Last line.', 'New last line.'))
  })

  it('puts two edits to different words of a paragraph together', () => {
    const [part] = parts(file(BEFORE, BEFORE.replace('short', 'brief'), BEFORE.replace('warm', 'friendly')))
    expect(part.both).toEqual({ text: 'Keep it brief and friendly.\n', how: 'together' })
  })

  it('offers two additions in the same place one after the other', () => {
    const [part] = parts(file('# A\n', '# A\nTheirs.', '# A\nMine.'))
    expect(part.both).toEqual({ text: 'Theirs.\nMine.', how: 'after' })
  })

  it('offers no combined version when one side removed the paragraph', () => {
    const [part] = parts(file(BEFORE, BEFORE.replace('Keep it short and warm.\n', ''), BEFORE.replace('short', 'quick')))
    expect(part.published.trim()).toBe('')
    expect(part.both).toBeNull()
  })

  it('has nothing to ask when both made the same change', () => {
    const same = BEFORE.replace('short', 'brief')
    expect(parts(file(BEFORE, same, same))).toEqual([])
    expect(joinParts(readParts(file(BEFORE, same, same)), [])).toBe(same)
  })
})

describe('joinParts', () => {
  const pieces = readParts(file(BEFORE, BEFORE.replace('short', 'brief'), BEFORE.replace('short', 'quick')))
  it('keeps typed text from running into the next line', () => {
    expect(joinParts(pieces, ['My words.'])).toBe(BEFORE.replace('Keep it short and warm.', 'My words.'))
  })
  it('lets a part be removed', () => {
    expect(joinParts(pieces, [''])).toBe(BEFORE.replace('Keep it short and warm.\n', ''))
  })
})

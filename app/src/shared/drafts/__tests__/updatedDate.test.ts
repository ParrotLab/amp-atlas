import { describe, expect, it } from 'vitest'
import { stampUpdated } from '../../system/updated'
import { combineDates, sameDate } from '../updatedDate'

const file = (date: string, first = 'One', last = 'Two') => `---\nname: x\nlast-updated: ${date}\n---\n${first}\n\nMiddle\n\n${last}\n`

describe('two people changing one file', () => {
  const before = file('2026-10-01 (Sam)')
  it('uses the newer date when nothing else clashes', () => {
    const yours = file('2026-10-05 (Casey)', 'Mine')
    const published = file('2026-10-04 (Riley)', 'One', 'Theirs')
    expect(combineDates({ before, yours, published })).toBe(file('2026-10-05 (Casey)', 'Mine', 'Theirs'))
  })
  it('still asks about words that clash, but not about the date', () => {
    const versions = { before, yours: file('2026-10-05', 'Mine'), published: file('2026-10-04', 'Theirs') }
    expect(combineDates(versions)).toBeNull()
    expect(sameDate(versions)).toEqual({ before: file('2026-10-05'), yours: file('2026-10-05', 'Mine'), published: file('2026-10-05', 'Theirs') })
  })
  it('leaves files without the property, and deleted ones, alone', () => {
    expect(combineDates({ before: 'a', yours: 'b', published: 'c' })).toBeNull()
    expect(combineDates({ before, yours: null, published: before })).toBeNull()
  })
})

describe('marking a file as changed today', () => {
  const now = new Date(2026, 11, 2)
  it('writes the date and first name', () => {
    expect(stampUpdated({ name: 'x', 'last-updated': '2026-10-01' }, 'Casey Lin', now)).toEqual({ name: 'x', 'last-updated': '2026-12-02 (Casey)' })
  })
  it('adds nothing to files that don’t have it', () => {
    const data = { name: 'x' }
    expect(stampUpdated(data, 'Casey', now)).toBe(data)
  })
})

import { describe, it, expect } from 'vitest'
import { slugify, subSystemFile } from '../scaffold'

it('makes a slug: lowercase, dashes for spaces, no punctuation or edges', () => {
  expect(slugify('My Q3 Plan!')).toBe('my-q3-plan')
  expect(slugify('  Hello  World  ')).toBe('hello-world')
})

describe('subSystemFile', () => {
  it('fills in the readme and keeps the name as typed', () => {
    const { path, content } = subSystemFile('Front Desk', '2026-07-08')
    expect(path).toBe('reference/Front Desk/README.md')
    expect(content).toContain('Front Desk')
    expect(content).not.toContain('{{')
  })

  it('stays one folder when the name has a slash', () => {
    expect(subSystemFile('Sales/Orders', '2026-07-08').path).toBe('reference/Sales-Orders/README.md')
  })
})

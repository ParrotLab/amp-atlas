import { readdirSync } from 'fs'
import { join } from 'path'
import { expect, it } from 'vitest'

it('has no two files a Mac or Windows would mix up', () => {
  // Imports leave the ending off, and those computers ignore capitals, so Steps.tsx and steps.ts are one name there.
  const names = readdirSync(join(__dirname, '../..'), { recursive: true, encoding: 'utf8' })
    .filter(f => /\.[jt]sx?$/.test(f))
    .map(f => f.replace(/(\.d)?\.[jt]sx?$/, '').toLowerCase())
  expect(names.length).toBeGreaterThan(100)
  expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([])
})

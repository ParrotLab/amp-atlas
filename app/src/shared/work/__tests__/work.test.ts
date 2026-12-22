import { describe, expect, it } from 'vitest'
import { findProjects, projectOf, publishedTitle, readProject } from '../work'

describe('projects in a work folder', () => {
  it.each([
    ['work/baking/projects/new-oven/a/b.md', 'work/baking/projects/new-oven'], ['work/projects/menu.md', 'work/projects/menu.md'],
    ['work/projects/README.md', null], ['work/projects/.archive/old/a.md', null], ['work/roadmap/2027.md', null], ['reference/projects/a.md', null],
  ])('%s: %s', (path, project) => expect(projectOf(path)).toBe(project))

  it('opens a project on its readme, then its pitch, then whatever it has', () => {
    const open = (...names: string[]) => findProjects(names.map((n) => `work/projects/x/${n}`)).map((p) => p.open.slice(16))
    expect([open('b.md', 'pitch.md', 'README.md'), open('b.md', 'pitch.md'), open('z/c.md', 'b.md'), open('z/c.md'), open('photo.png')])
      .toEqual([['README.md'], ['pitch.md'], ['b.md'], ['z/c.md'], []])
  })

  it.each([
    ['---\nowner: riley\nstatus: Complete\n---\n', 'riley', 'done'], ['Owner: Riley\nStatus: parked for now\n', 'Riley', 'paused'],
    ['**Owners:** Riley (stock) · Sam\n', 'Riley', null], ['# Nothing\n', null, null], ['**Status:** ✅ COMPLETE', null, 'done'],
  ])('reads %j', (source, owner, state) => expect(readProject(source)).toMatchObject({ owner, state }))

  it('names a published change the way its author did', () => {
    expect(publishedTitle('Merge pull request #3 from x/y', '\nNew prices\n')).toBe('New prices')
    expect(publishedTitle('New prices (#3)', '')).toBe('New prices')
  })
})

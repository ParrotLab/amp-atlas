import { describe, expect, it } from 'vitest'
import { breakthroughId, partOf, planProject, progressOf, readBreakthrough, readUpdates, summaryOf, writeLink } from '../planning'

const LIVE = { branch: null, folder: '/demo' }
const project = (docs: Record<string, string>) => planProject(
  { path: 'work/projects/ovens', open: 'work/projects/ovens/README.md', name: 'Ovens', owner: null, state: null, approved: true, changedAt: null }, docs, LIVE)

describe('a project’s properties', () => {
  it('reads them from the readme, and from the pitch when the readme leaves them out', () => {
    const p = project({
      'README.md': '---\nowner: Casey, Riley\nsystems: [Kitchen, Shop]\nlinks:\n  - "[Rota](https://rota.example.com/a)"\n  - "[Bad](javascript:alert)"\n---\n# Start the ovens earlier\n',
      'pitch.md': '---\nowner: Sam\nends: 2027-01-08 (Friday)\nstage: Kickoff\n---\n# Pitch: Something else\n',
    })
    expect(p).toMatchObject({ title: 'Start the ovens earlier', owners: ['Casey', 'Riley'], systems: ['Kitchen', 'Shop'], ends: '2027-01-08', stage: 'Kickoff', links: [{ name: 'Rota', url: 'https://rota.example.com/a' }] })
  })
  it('knows an older folder that says nothing about itself, and calls it by its folder’s name', () => {
    expect(project({ 'README.md': '# Overview\n\nSome notes.' })).toMatchObject({ title: 'Ovens', setUp: false })
    expect(project({ 'README.md': '# Ovens at five\n\n**Status:** In progress' })).toMatchObject({ title: 'Ovens at five', setUp: true })
  })
  it('finds the drafts linked to it, and leaves out notes that aren’t one', () => {
    const p = project({ 'README.md': '# A', 'drafts/rota.md': '---\ndraft: draft/rota\ntitle: New rota\n---\n', 'drafts/note.md': 'Just a note' })
    expect(p.linkedDrafts).toEqual([{ path: 'work/projects/ovens/drafts/rota.md', branch: 'draft/rota', title: 'New rota', system: null, by: null, started: null }])
    expect(p.files).toEqual(['work/projects/ovens/README.md'])
  })
  it('writes links it can read back', () => {
    const link = { name: 'Rota [new]', url: 'https://rota.example.com/a(b)' }
    expect(project({ 'README.md': `---\nlinks:\n  - "${writeLink(link)}"\n---\n` }).links).toEqual([{ name: 'Rota new', url: 'https://rota.example.com/a(b%29' }])
  })
})

describe('updates', () => {
  it('reads them in the order they’re written, with what each one says', () => {
    const [latest, before] = readUpdates('# Updates: Ovens\n\n## 2027-01-09\n\n**Status:** On track\n**What changed:** All of them do.\n\n## 2027-01-02\n\n**Status:** At risk\n**What changed:** One oven\nstarts at five.\n**Next:** \n**Confirmed by:** Casey\n')
    expect(latest).toMatchObject({ date: '2027-01-09', going: 'on-track', confirmedBy: null })
    expect(before).toMatchObject({ going: 'at-risk', confirmedBy: 'Casey', says: [{ label: 'What changed', text: 'One oven starts at five.' }] })
    expect(summaryOf(before)).toBe('One oven starts at five.')
  })
})

describe('breakthroughs', () => {
  const read = (head: string) => readBreakthrough('work/breakthroughs/noon/breakthrough.md', `---\n${head}\n---\n# Sell out by noon\n`, LIVE)

  it('is a document in its own folder, for the company or a sub-system', () => {
    expect(breakthroughId('work/breakthroughs/noon/breakthrough.md')).toBe('noon')
    expect(breakthroughId('work/shop/breakthroughs/noon/breakthrough.md')).toBe('noon')
    expect(breakthroughId('work/projects/noon/README.md')).toBeNull()
  })
  it('knows its projects by its folder or its title', () => {
    const b = read('status: In progress')
    expect([{ breakthrough: 'noon' }, { breakthrough: 'sell out by noon' }, { breakthrough: 'other' }, { breakthrough: null }].map((p) => partOf(p, b))).toEqual([true, true, false, false])
  })
  it('shows how far its number is, and nothing when it isn’t about one', () => {
    expect(progressOf(read('now: 72%\ntarget: 80%'))).toEqual({ at: 72, goal: 80 })
    expect(progressOf(read('now: 30\ntarget: 15'))).toEqual({ at: 100, goal: 50 })
    expect(progressOf(read('now: soon'))).toBeNull()
  })
})

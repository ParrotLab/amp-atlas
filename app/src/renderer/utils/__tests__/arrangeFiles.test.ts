import { describe, expect, it } from 'vitest'
import { readSystem } from '../../../shared/system/readSystem'
import { arrangeFiles, type FileRow, pathToFile } from '../arrangeFiles'
import { describeFile } from '../describeFile'
import type { Arrangement } from '../fileListSetting'
import { friendlyFileName } from '../naming'

const FILES: Record<string, string> = {
  'README.md': '# Demo', 'CLAUDE.md': '# Demo', 'logo.png': '', 'tools/count.py': '',
  '.claude/settings.json': '{}',
  '.claude/skills/desk__take-order-playbook/SKILL.md': '---\nsub-system: desk\n---\n',
  '.claude/skills/desk__take-order-playbook/references/menu.md': '',
  '.claude/skills/oven__clean-oven-sop/SKILL.md': '---\nsub-system: oven\n---\n',
  '.claude/skills/say-hello/SKILL.md': '',
  '.claude/skills/not-a-playbook/notes.md': '',
  '.claude/agents/desk-agent.md': '---\nskills: desk__take-order-playbook\n---\n',
  '.claude/agents/helper.md': '',
  'readmes/desk.md': '', 'readmes/SYSTEM.md': '',
  'reference/desk/opening-hours.md': '', 'reference/shared/tone.md': '',
  'work/oven/new-door/pitch.md': '', 'work/roadmap/2027.md': '',
}
const contents = {
  files: Object.keys(FILES), folders: ['work/empty', '.github', '.github/workflows'], id: null, name: null, about: null, metrics: null,
  system: readSystem(FILES),
}
const arrange = (arrangement: Arrangement, more = {}) => arrangeFiles(contents, { arrangement, friendlyNames: true, showExtensions: false, ...more })
const outline = (rows: FileRow[], depth = 0): string[] => rows.flatMap(r => ['  '.repeat(depth) + r.label, ...outline(r.children ?? [], depth + 1)])
const lines = (...args: Parameters<typeof arrange>) => arrange(...args).flatMap(s => [`# ${s.label}`, ...outline(s.rows)])
const opened = (rows: FileRow[]): string[] => rows.flatMap(r => [...(r.opens ? [r.opens] : []), ...opened(r.children ?? [])])

describe('arranging a system’s files', () => {
  it.each(['folders', 'sections', 'sub-systems'] as const)('%s: every file is there once', arrangement => {
    const sections = arrange(arrangement)
    expect(opened(sections.flatMap(s => s.rows)).sort()).toEqual([...contents.files].sort())
    for (const file of contents.files) expect(pathToFile(sections, file), file).not.toBeNull()
    const ids: string[] = []
    const collect = (rows: FileRow[]): void => rows.forEach(r => { ids.push(r.id); collect(r.children ?? []) })
    sections.forEach(s => { ids.push(s.id); collect(s.rows) })
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('sections: splits playbooks by sub-system', () => {
    expect(lines('sections')).toEqual([
      '# Instructions', 'CLAUDE', 'README',
      '# Playbooks', 'Desk', '  Take order', '    References', '      Menu', 'Oven', '  Clean oven', 'No sub-system', '  Say hello', 'Not a playbook', '  Notes',
      '# Agents', 'Desk agent', 'Helper',
      '# Readmes', 'Desk', 'SYSTEM',
      '# Reference', 'Desk', '  Opening hours', 'Shared', '  Tone',
      '# Work', 'Empty', 'Oven', '  New door', '    Pitch', 'Roadmap', '  2027',
      '# Other files', 'Tools', '  Count.py', 'Logo.png', '.claude', '  Settings.json',
    ])
  })

  it('sub-systems: puts everything for one sub-system together', () => {
    expect(lines('sub-systems').slice(0, 33)).toEqual([
      '# System', 'CLAUDE', 'README', 'SYSTEM', 'Agents', '  Helper', 'Playbooks', '  Say hello', '  Not a playbook', '    Notes', 'Work', '  Empty', '  Roadmap', '    2027',
      '# Sub-systems',
      'Desk', '  README', '  Agents', '    Desk agent', '  Playbooks', '    Take order', '      References', '        Menu', '  Reference', '    Opening hours',
      'Oven', '  Playbooks', '    Clean oven', '  Work', '    New door', '      Pitch',
      '# Shared reference', 'Shared',
    ])
  })

  it('folders: shows real names, without grouping', () => {
    const rows = lines('folders', { showExtensions: true })
    expect(rows).toContain('    desk__take-order-playbook')
    expect(rows).toContain('      SKILL.md')
    expect(rows.join()).not.toContain('.github')
  })

  it('can show file names as they are', () => {
    expect(lines('sections', { friendlyNames: false, showExtensions: true })).toEqual(expect.arrayContaining(['  desk__take-order-playbook', '  opening-hours.md']))
  })

  it('knows what to open for a file to show', () => {
    expect(pathToFile(arrange('sections'), '.claude/skills/desk__take-order-playbook/SKILL.md')).toEqual(['playbooks', 'playbooks:desk'])
    expect(pathToFile(arrange('sections'), 'gone.md')).toBeNull()
  })
})

describe('friendly file names', () => {
  it.each([
    ['good-issue_standard.md', 'Good issue standard'], ['README.md', 'README'], ['My Notes.md', 'My Notes'],
    ['2026-10-06-kickoff.md', '2026-10-06 Kickoff'], ['2026-10-06.md', '2026-10-06'], ['week-1.results.csv', 'Week 1.results.csv'], ['.claude', '.claude'], ['_index.md', 'Index'],
  ])('%s', (file, name) => expect(friendlyFileName(file)).toBe(name))
})

describe('describing a file', () => {
  it.each([
    ['.claude/skills/desk__take-order-playbook/SKILL.md', 'Playbook', 'Take order', 'desk'],
    ['.claude/skills/oven__clean-oven-sop/SKILL.md', 'SOP', 'Clean oven', 'oven'],
    ['.claude/agents/desk-agent.md', 'Agent', 'Desk agent', 'desk'],
    ['readmes/desk.md', 'Readme', 'Desk', 'desk'], ['reference/desk/opening-hours.md', 'Reference', 'Opening hours', 'desk'],
    ['work/roadmap/2027.md', 'Work', '2027', undefined], ['CLAUDE.md', 'Instructions', 'CLAUDE', undefined], ['logo.png', 'File', 'Logo.png', undefined],
  ])('%s', (path, type, title, subSystem) => {
    const about = describeFile(path, contents.system)
    expect([about.type, about.title, about.subSystem?.id]).toEqual([type, title, subSystem])
  })
  it('names the agents that run a playbook', () => {
    expect(describeFile('.claude/skills/desk__take-order-playbook/SKILL.md', contents.system).runBy.map(a => a.id)).toEqual(['desk-agent'])
  })
})

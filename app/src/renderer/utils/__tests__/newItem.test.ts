import { describe, expect, it } from 'vitest'
import { readProperties, readSystem } from '../../../shared/system/readSystem'
import { addToAgent, askClaudeFor, draftNameFor, filesFor, placeFor, type NewItem } from '../newItem'

const item = (change: Partial<NewItem> = {}): NewItem => ({
  kind: 'playbook', name: 'Plan the week’s bakes', subSystem: 'baking', runMode: 'autonomous', purpose: 'Every Friday: plan next week’s bakes.', ...change,
})
const facts = { system: 'kitchen', updated: '2026-10-28 (Casey)', standards: {} }

describe('where a new item goes', () => {
  it('names playbooks and SOPs after their sub-system', () => {
    expect(placeFor(item({ name: 'Check stock' }))?.files).toEqual(['.claude/skills/baking__check-stock-playbook/SKILL.md'])
    expect(placeFor(item({ name: 'Check stock SOP', kind: 'sop' }))?.id).toBe('baking__check-stock-sop')
    expect(placeFor(item({ name: 'Check stock', subSystem: '' }))?.id).toBe('check-stock-playbook')
  })
  it('puts projects with the rest of the sub-system’s work', () => {
    expect(placeFor(item({ name: 'New oven', kind: 'project' }))?.files).toEqual(['work/baking/projects/new-oven/pitch.md', 'work/baking/projects/new-oven/braindump.md'])
    expect(placeFor(item({ name: 'New oven', kind: 'project', subSystem: '' }))?.folder).toBe('work/projects/new-oven')
  })
  it('needs a name it can use', () => {
    expect(placeFor(item({ name: ' ?! ' }))).toBeNull()
  })
  it('names the draft', () => {
    expect(draftNameFor('Flag late orders ')).toBe('Add flag late orders')
    expect(draftNameFor('EOD check')).toBe('Add EOD check')
  })
})

describe('what a new item starts with', () => {
  it('fills in properties that read back the same, whatever was typed', () => {
    for (const purpose of ['Every Friday: plan it.', 'Say "hi" # then stop', 'Two\nlines', '- a', '$& {{name}}', 'true', '']) {
      const [file] = filesFor(item({ purpose }), facts)
      const { properties, valid } = readProperties(file.content)
      expect(valid).toBe(true)
      expect(properties).toMatchObject({
        name: 'baking__plan-the-week-s-bakes-playbook', description: purpose ? purpose.replace(/\s+/g, ' ') : null,
        'sub-system': 'baking', 'run-mode': 'autonomous', 'last-updated': '2026-10-28 (Casey)',
      })
      expect(file.content.replaceAll('$& {{name}}', '')).not.toContain('{{name}}')
    }
  })
  it('is read as part of the system', () => {
    const [{ path, content }] = filesFor(item({ kind: 'sop', name: 'Open the shop' }), facts)
    expect(readSystem({ [path]: content })).toMatchObject({ playbooks: [{ kind: 'sop', subSystem: 'baking', runMode: 'interactive' }], needsFixing: [] })
  })
  it('uses the company’s own version when there is one', () => {
    const [file] = filesFor(item(), { ...facts, standards: { playbook: '---\nname: {{id}}\n---\n# {{name}} for {{system}} {{other}}\n' } })
    expect(file.content).toBe('---\nname: baking__plan-the-week-s-bakes-playbook\n---\n# Plan the week’s bakes for kitchen {{other}}\n')
  })
  it('asks Claude about the right file', () => {
    expect(askClaudeFor(item(), 'a/SKILL.md')).toContain('a/SKILL.md')
  })
})

describe('adding a playbook to an agent', () => {
  const add = (head: string) => addToAgent(`---\nname: desk-agent\n${head}model: x\n---\n\nBody\nskills: no\n`, 'new')
  const expected = (head: string) => `---\nname: desk-agent\n${head}model: x\n---\n\nBody\nskills: no\n`
  it('changes only the list, however it’s written', () => {
    expect(add('skills:\n  - one\n  - two\n')).toBe(expected('skills:\n  - one\n  - two\n  - new\n'))
    expect(add('skills:\n- one\n')).toBe(expected('skills:\n- one\n- new\n'))
    expect(add('skills: one, two\n')).toBe(expected('skills: one, two, new\n'))
    expect(add('skills: [one, two]\n')).toBe(expected('skills: [one, two, new]\n'))
    expect(add('skills: []\n')).toBe(expected('skills:\n  - new\n'))
    expect(add('skills:\n')).toBe(expected('skills:\n  - new\n'))
  })
  it('starts a list when there is none', () => {
    expect(add('')).toBe('---\nname: desk-agent\nmodel: x\nskills:\n  - new\n---\n\nBody\nskills: no\n')
  })
  it('keeps the file’s line endings', () => {
    expect(addToAgent('---\r\nskills:\r\n  - one\r\n---\r\nBody\r\n', 'new')).toBe('---\r\nskills:\r\n  - one\r\n  - new\r\n---\r\nBody\r\n')
  })
  it('leaves a list it can’t read alone', () => {
    expect(add('skills: *shared\n')).toBeNull()
    expect(addToAgent('No properties', 'new')).toBeNull()
  })
})

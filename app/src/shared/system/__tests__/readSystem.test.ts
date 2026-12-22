import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadSystem } from '../loadSystem'
import { readProperties, readSystem } from '../readSystem'

const skill = (id: string) => `.claude/skills/${id}/SKILL.md`
const file = (properties: string, body = '') => `---\n${properties}\n---\n\n${body}`
const one = (id: string, properties: string, body?: string) => readSystem({ [skill(id)]: file(properties, body) }).playbooks[0]

describe('reading playbooks', () => {
  it('reads one written the standard way', () => {
    expect(one('stock__count-shelves-playbook', [
      'name: stock__count-shelves-playbook', 'description: Count what is left.', 'sub-system: stock',
      'run-mode: autonomous', 'status: A (Great)', 'owner: Casey', 'last-updated: 2026-10-06 (Casey)',
    ].join('\n'))).toEqual({
      id: 'stock__count-shelves-playbook', name: 'Count shelves', kind: 'playbook', path: skill('stock__count-shelves-playbook'),
      description: 'Count what is left.', subSystem: 'stock', runMode: 'autonomous', stage: 'live', grade: 'A', owner: 'Casey',
      updated: { date: '2026-10-06', by: 'Casey' },
    })
  })

  it.each([
    ['Not Yet Graded', 'live', null],
    ['B (Useful)', 'live', 'B'],
    ['Reviewed - A', 'live', 'A'],
    ['reviewed', 'live', null],
    ['active', 'live', null],
    ['Draft — pending review by Casey', 'draft', null],
    ['Future', 'future', null],
  ])('understands the status “%s”', (status, stage, grade) => {
    expect(one('a__b', `status: ${status}`)).toMatchObject({ stage, grade })
  })

  it('finds the sub-system from its old name, or from the playbook’s name', () => {
    expect(one('care__reply', 'sub-pillar: Customer Care').subSystem).toBe('customer-care')
    expect(one('care__reply', 'name: care__reply').subSystem).toBe('care')
    expect(one('plan-a-trip', 'name: plan-a-trip').subSystem).toBeNull()
  })

  it('takes the first word of a run mode that explains itself', () => {
    expect(one('a__b', 'run-mode: autonomous (first runs interactive)').runMode).toBe('autonomous')
    expect(one('a__b', 'run-mode: sometimes').runMode).toBeNull()
  })

  it('tells SOPs apart, and skips archived ones', () => {
    const { playbooks } = readSystem({ [skill('a__close-up-sop')]: file('name: x'), [skill('_archive')]: file('name: y'), '.claude/skills/_archive/old/SKILL.md': file('name: z') })
    expect(playbooks.map((p) => [p.name, p.kind])).toEqual([['Close up', 'sop']])
  })

  it('writes names the way the files do', () => {
    const { playbooks } = readSystem({
      [skill('a__eod-check-playbook')]: file('name: a__eod-check-playbook', 'The EOD check. See `eod-check/`.'),
      [skill('a__linkedin-post')]: file('name: x', 'A LinkedIn post.'),
      [skill('a__send-eod-note')]: file('name: x', 'Send it.'),
      [skill('a__draft-plan')]: file('name: x', 'DRAFT mode makes a draft.'),
    })
    expect(playbooks.map((p) => p.name)).toEqual(['Draft plan', 'EOD check', 'LinkedIn post', 'Send EOD note'])
  })
})

describe('properties', () => {
  it('still reads a file with a colon in its description, and says it needs fixing', () => {
    const system = readSystem({ [skill('a__b')]: file('name: a__b\ndescription: Two modes. DRAFT: starts one.\nstatus: Draft') })
    expect(system.playbooks[0]).toMatchObject({ description: 'Two modes. DRAFT: starts one.', stage: 'draft' })
    expect(system.needsFixing).toEqual([skill('a__b')])
  })

  it('reads lists line by line too', () => {
    const { properties, valid } = readProperties('---\r\nabout: one: two\r\nskills:\r\n  - "a"\r\n  - b\r\nmodel: x\r\n---\r\nHi')
    expect(valid).toBe(false)
    expect(properties).toEqual({ about: 'one: two', skills: ['a', 'b'], model: 'x' })
  })

  it('leaves a file without properties alone', () => {
    expect(readProperties('# Title\n\n---\n')).toEqual({ properties: {}, body: '# Title\n\n---\n', valid: true })
    expect(readProperties('---\nname: never closed\n').valid).toBe(false)
  })
})

describe('sub-systems and agents', () => {
  const files = {
    [skill('support__reply-playbook')]: file('sub-pillar: support'),
    [skill('desk__take-order-playbook')]: file('sub-system: order-desk'),
    '.claude/agents/desk-agent.md': file('name: desk-agent\ndescription: Runs the desk.\nskills:\n  - desk__take-order-playbook\nrun-mode: autonomous'),
    '.claude/agents/other-agent.md': file('name: other-agent\nskills: one, two'),
    'readmes/ORDER-DESK.md': '# Order desk\n\n**Owner:** Morgan\n',
    'readmes/SYSTEM.md': '# System',
  }

  it('uses the company’s names, order and managers when it has them', () => {
    const { subSystems, playbooks } = readSystem(files, { subSystems: [
      { id: 'order-desk', name: 'Order desk', alsoCalled: [] },
      { id: 'customer-care', name: 'Customer care', manager: 'larkspur-morgan', alsoCalled: ['Support'] },
      { id: 'returns', name: 'Returns', alsoCalled: [] },
    ] })
    expect(playbooks.map((p) => p.subSystem)).toEqual(['order-desk', 'customer-care'])
    expect(subSystems).toEqual([
      { id: 'order-desk', name: 'Order desk', manager: 'Morgan', readme: 'readmes/ORDER-DESK.md' },
      { id: 'customer-care', name: 'Customer care', manager: 'larkspur-morgan', readme: null },
      { id: 'returns', name: 'Returns', manager: null, readme: null },
    ])
  })

  it('works them out from the files when it doesn’t', () => {
    expect(readSystem(files).subSystems.map((s) => s.name)).toEqual(['Order desk', 'Support'])
  })

  it('lists what each agent runs', () => {
    expect(readSystem(files).agents.map((a) => [a.id, a.playbooks, a.runMode])).toEqual([
      ['desk-agent', ['desk__take-order-playbook'], 'autonomous'], ['other-agent', ['one', 'two'], null],
    ])
  })
})

describe('loading from a folder', () => {
  let dir: string
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'atlas-system-')) })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('reads what is there, and doesn’t follow links', () => {
    mkdirSync(join(dir, 'sys/.claude/skills/a__b'), { recursive: true })
    mkdirSync(join(dir, 'outside'))
    writeFileSync(join(dir, 'sys/.claude/skills/a__b/SKILL.md'), file('name: a__b'))
    writeFileSync(join(dir, 'outside/SKILL.md'), file('name: secret'))
    symlinkSync(join(dir, 'outside'), join(dir, 'sys/.claude/skills/linked'))
    expect(loadSystem(join(dir, 'sys')).playbooks.map((p) => p.id)).toEqual(['a__b'])
    expect(loadSystem(join(dir, 'nowhere'))).toEqual({ subSystems: [], playbooks: [], agents: [], needsFixing: [] })
  })
})

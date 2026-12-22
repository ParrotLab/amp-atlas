import { expect, it } from 'vitest'
import { checkSystem } from '../checkSystem'
import { readSystem } from '../readSystem'

const skill = (id: string, more = 'run-mode: interactive\n') => ({ [`.claude/skills/${id}/SKILL.md`]: `---\ndescription: ${id}\n${more}---\n` })
const agent = (id: string, skills: string) => ({ [`.claude/agents/${id}.md`]: `---\ndescription: ${id}\nskills: ${skills}\n---\n` })
const whole = { 'README.md': '', 'CLAUDE.md': '', 'readmes/SYSTEM.md': '', 'readmes/BAKING.md': '', 'reference/a.md': '', 'work/b.md': '' }

const check = (files: Record<string, string>, others: Record<string, Record<string, string>> = {}) => Object.fromEntries(
  checkSystem(readSystem(files), Object.keys(files), Object.entries(others).map(([name, f]) => ({ name, system: readSystem(f) })))
    .filter((c) => c.problems.length).map((c) => [c.about, c.problems.map((p) => p.message)]),
)

it('finds nothing wrong with a complete system', () => {
  expect(check({ ...whole, ...skill('baking__count-loaves-playbook'), ...skill('baking__open-shop-sop', ''), ...agent('baking-agent', 'baking__count-loaves-playbook') })).toEqual({})
})

it('says which standard files are missing, and why they matter', () => {
  const found = check(skill('baking__count-loaves-playbook'))['The standard files are there']
  expect(found).toHaveLength(6)
  expect(found).toContain('There’s no CLAUDE.md. Every system has one, because Claude starts there.')
  expect(found).toContain('Baking has no page in readmes that explains it.')
})

it('finds a playbook or agent that lives in two places', () => {
  const found = check(
    { ...whole, ...skill('baking__count-loaves-playbook'), ...skill('count-loaves'), ...skill('baking__plan-week-playbook'), ...agent('baking-agent', '') },
    { Shop: { ...skill('selling__plan-week-playbook'), ...agent('baking-agent', '') } },
  )['Every playbook and agent has one home']
  expect(found.map((m) => m.replace(/ Keep.*/, ''))).toEqual([
    'Count loaves is here twice, as baking__count-loaves-playbook and count-loaves.',
    'Plan week is in Shop too.',
    'Baking agent is in Shop too.',
  ])
})

it('lets two sub-systems each have a playbook with the same name', () => {
  expect(check({ ...whole, 'readmes/shop.md': '', ...skill('baking__draft-answer-playbook'), ...skill('shop__draft-answer-playbook') })).toEqual({})
})

it('finds agents that name playbooks that are gone, and playbooks that say too little', () => {
  const found = check({ ...whole, ...skill('loose', ''), ...skill('baking__plan-week-playbook', 'run-mode: interactive\nnote: a: b\n'), ...agent('baking-agent', 'baking__plan-week-playbook, baking__lost, baking__gone') })
  expect(found).toMatchObject({
    'Agents only name playbooks that exist': ['Baking agent runs baking__lost and baking__gone, which aren’t in this system.'],
    'Playbooks say which sub-system they’re in': ['Loose doesn’t say which sub-system it’s part of.'],
    'Playbooks say if they run by themselves': ['Loose has no run mode.'],
  })
  expect(found['Properties can be read']).toHaveLength(1)
})

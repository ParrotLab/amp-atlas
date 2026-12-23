import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import SearchEverything from '../SearchEverything'
import { forgetEverySystem } from '../../hooks/useEverySystem'
import { createFakeApi, ROOT } from '../../pages/__tests__/fakeApi'
import { saveSystems } from '../../utils/systemStore'

const Where = () => { const { pathname, search } = useLocation(); return <output>{pathname + search}</output> }
const onClose = vi.fn()

beforeEach(() => {
  localStorage.clear()
  forgetEverySystem()
  onClose.mockClear()
  Element.prototype.scrollIntoView = () => {}
  saveSystems([{ id: 'demo', name: 'Demo System', folderPath: ROOT, icon: 'book', gradient: '' }])
  const { api, world } = createFakeApi()
  Object.assign(world.branches.main, {
    '.claude/skills/baking__count-loaves-playbook/SKILL.md': '---\ndescription: Counts what came out of the oven\n---\nWeigh each loaf.\n',
    '.claude/skills/baking__open-shop-sop/SKILL.md': '---\ndescription: Unlock the door\n---\n',
    '.claude/agents/baking-agent.md': '---\ndescription: Bakes\nskills: baking__count-loaves-playbook\n---\n',
  })
  api.company.team.mockResolvedValue({ gates: [], stalledAfterDays: 7, jobsNeedProject: false, people: [{ login: 'riley', name: 'Riley Stone', role: 'manager', systems: ['demo'] }] })
  ;(window as unknown as { api: unknown }).api = api
  render(<MemoryRouter><SearchEverything onClose={onClose} /><Where /></MemoryRouter>)
})
afterEach(cleanup)

const names = () => screen.queryAllByRole('option').map(o => o.querySelector('b')?.textContent)
const search = async (words: string) => { await userEvent.clear(screen.getByRole('combobox')); await userEvent.type(screen.getByRole('combobox'), words) }

it('finds playbooks, agents, people, sub-systems and text, with names first', async () => {
  await search('oven')
  await waitFor(() => expect(names()).toEqual(['Count loaves']))
  await search('baking')
  await waitFor(() => expect(names()).toEqual(expect.arrayContaining(['Baking agent', 'Baking'])))
  await search('riley')
  await waitFor(() => expect(names()).toEqual(['Riley Stone']))
  await search('weigh each')
  await waitFor(() => expect(names()).toEqual(['Count loaves']))
  expect(screen.getByRole('group', { name: 'In the text' })).toBeTruthy()
  await search('zebra')
  expect(await screen.findByText('Nothing matches “zebra”.')).toBeTruthy()
})

it('opens the chosen result with the keyboard', async () => {
  await search('ba')
  await waitFor(() => expect(names().length).toBeGreaterThan(1))
  await search('open shop')
  await waitFor(() => expect(names()).toEqual(['Open shop']))
  await userEvent.keyboard('{Enter}')
  expect(onClose).toHaveBeenCalled()
  expect(screen.getByRole('status').textContent).toBe(`/system/demo?open=${encodeURIComponent('.claude/skills/baking__open-shop-sop/SKILL.md')}`)
})

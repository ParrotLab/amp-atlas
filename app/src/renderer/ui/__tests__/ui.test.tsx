import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import DataTable from '../DataTable'
import HoverCard from '../HoverCard'
import { Breadcrumbs } from '../PageHeader'
import { SYSTEM_ICONS } from '../../../shared/company/schema'
import { iconMap } from '../../components/SystemIcons'
import { HealthShape } from '../Shapes'

afterEach(cleanup)

describe('shapes', () => {
  it('says the health in words, not only in color', () => {
    render(<><HealthShape health="watch" /><HealthShape health="none" /></>)
    expect(screen.getByRole('img', { name: 'Close to target' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'No metrics yet' })).toBeTruthy()
  })

  it('has a drawing for every icon the settings can name', () => {
    expect(SYSTEM_ICONS.filter(icon => !iconMap[icon])).toEqual([])
  })
})

describe('hover card', () => {
  it('opens with the keyboard and closes with Escape', async () => {
    render(<HoverCard trigger="agent" title="support-agent">6 jobs</HoverCard>)
    const trigger = screen.getByText('agent')
    fireEvent.focus(trigger)
    const card = await screen.findByRole('tooltip')
    expect(card.textContent).toContain('6 jobs')
    expect(trigger.getAttribute('aria-describedby')).toBe(card.id)
    fireEvent.keyDown(trigger, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
  })
})

describe('table', () => {
  const columns = [{ key: 'name', header: 'Name', cell: (r: { id: string }) => <>{r.id} <button>More</button></> }]

  it('opens a row with Enter, but not from a button inside it', () => {
    const onOpen = vi.fn()
    render(<DataTable label="Things" columns={columns} rows={[{ id: 'one' }]} rowKey={r => r.id} empty="None" onOpen={onOpen} />)
    fireEvent.keyDown(screen.getByRole('button'), { key: 'Enter' })
    expect(onOpen).not.toHaveBeenCalled()
    fireEvent.keyDown(screen.getAllByRole('row')[1], { key: 'Enter' })
    expect(onOpen).toHaveBeenCalledWith({ id: 'one' })
  })

  it('says when there is nothing to list', () => {
    render(<DataTable label="Things" columns={columns} rows={[]} rowKey={r => r.id} empty="Nothing yet" />)
    expect(screen.getByText('Nothing yet')).toBeTruthy()
  })
})

describe('breadcrumbs', () => {
  it('links every step except the current page', () => {
    render(<MemoryRouter><Breadcrumbs items={[{ label: 'Inbox', to: '/inbox' }, { label: 'Spring', to: '/x' }]} /></MemoryRouter>)
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.getByText('Spring').getAttribute('aria-current')).toBe('page')
  })
})

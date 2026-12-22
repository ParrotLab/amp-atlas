import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import DataTable from '../DataTable'
import HoverCard from '../HoverCard'
import { Breadcrumbs } from '../PageHeader'
import { HealthShape, SubSystemShape } from '../Shapes'

afterEach(cleanup)

describe('shapes', () => {
  it('says the health in words, not only in color', () => {
    render(<><HealthShape health="watch" /><HealthShape health="none" /></>)
    expect(screen.getByRole('img', { name: 'Watch' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'No metrics yet' })).toBeTruthy()
  })

  it.each([[1.4, '100%'], [-1, '0%'], [0.6, '60%']])('keeps a ring of %s within its circle', (progress, filled) => {
    render(<SubSystemShape label="Support" progress={progress} health="on-track" />)
    expect(screen.getByRole('img', { name: 'Support' }).getAttribute('style')).toMatch(new RegExp(`0(%|px)?,? ?(currentcolor )?${filled}`, 'i'))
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

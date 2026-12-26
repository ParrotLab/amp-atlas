import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import PlanRows, { planOf } from '../PlanRows'

afterEach(cleanup)

describe('a project’s properties in the editor', () => {
  it('are in the document the project opens on, and not in the others', () => {
    const files = ['work/projects/ovens/README.md', 'work/projects/ovens/pitch.md', 'work/shop/projects/sign/pitch.md', 'work/breakthroughs/noon/breakthrough.md']
    expect(files.map(f => planOf(f, files))).toEqual(['project', undefined, 'project', 'breakthrough'])
  })
  it('can all be filled in, even when the file has none yet', () => {
    const onSet = vi.fn()
    render(<PlanRows kind="project" data={{ owners: ['Casey', 'Riley'] }} readOnly={false} onSet={onSet} />)
    expect((screen.getByLabelText('Owner') as HTMLInputElement).value).toBe('Casey, Riley')
    fireEvent.change(screen.getByLabelText('Owner'), { target: { value: 'Casey' } })
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '2027-02-05' } })
    expect(onSet.mock.calls).toEqual([['owners', 'Casey'], ['ends', '2027-02-05']])
  })
  it('keeps a status or date that’s written another way', () => {
    render(<PlanRows kind="project" data={{ status: 'Waiting on Riley', ends: '2027-01-08 (Friday)' }} readOnly={false} onSet={vi.fn()} />)
    expect(screen.getByText('Waiting on Riley')).toBeTruthy()
    expect((screen.getByLabelText('Ends') as HTMLInputElement).value).toBe('2027-01-08 (Friday)')
  })
})

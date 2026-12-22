import { describe, expect, it } from 'vitest'
import { idForRepo, nameForRepo } from '../newSystem'

describe('naming a new system after its repo', () => {
  it.each([
    ['bakery/orders_system', 'Orders System', 'orders'],
    ['bakery/Front-Desk', 'Front Desk', 'front-desk'],
    ['bakery/system', 'System', 'system'],
  ])('%s', (repo, name, id) => {
    expect(nameForRepo(repo)).toBe(name)
    expect(idForRepo(repo, [])).toBe(id)
  })
  it('never reuses an id', () => { expect(idForRepo('bakery/orders_system', ['orders', 'orders-2'])).toBe('orders-3') })
})

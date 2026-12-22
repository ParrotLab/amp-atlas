import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: {} }))
import { pageFor } from '../openLink'

describe('links that open Atlas', () => {
  it('opens an inbox item', () => expect(pageFor('atlas://inbox/item-42')).toBe('/inbox/item-42'))
  it.each(['atlas://settings/people', 'atlas://inbox/../settings', 'atlas://inbox/a%2Fb', 'atlas://inbox/', 'https://inbox/a', 'atlas://inbox/a?approve=1'])('ignores %s', (link) => {
    expect(pageFor(link)).toBeNull()
  })
})

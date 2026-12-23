import { describe, expect, it } from 'vitest'
import type { RunEvent } from '../../../shared/api/types'
import { stepsOf } from '../stepsOf'

const say = (text: string) => stepsOf([{ id: '1', position: 0, at: '2026-01-05T09:00:00Z', type: 'message', text, tool: null, failed: false } as RunEvent])[0]

describe('what an agent said', () => {
  it('shows a sentence or two once, in full', () => {
    const text = 'I asked Riley which bread it is, who it’s for and when it’s needed. '.repeat(3).trim()
    expect(say(text)).toMatchObject({ title: text, detail: '' })
  })
  it('keeps everything after the first line as the detail', () => {
    expect(say('## The **count**\n\n- 40 white\n- 12 rye')).toMatchObject({ title: 'The count', detail: '- 40 white\n- 12 rye' })
  })
  it('splits a very long line between words, without repeating any', () => {
    const text = Array.from({ length: 150 }, (_, i) => `loaf${i}`).join(' ')
    const { title, detail } = say(`${text}\nDone.`)
    expect(`${title.slice(0, -1)} ${detail.slice(1)}`).toBe(`${text}\n\nDone.`)
  })
})

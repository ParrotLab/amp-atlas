import { describe, expect, it } from 'vitest'
import { readStatus, STATUS, STATUSES } from '../planning'
import { addNote, changeTask, isLate, newTasks, openFirst, readTasks, splitNotes, taskKeys, writeTask } from '../tasks'

const FILE = '# Tasks: Ovens\n\nWhat’s left.\n\n## Ask the baker\n\n**Status:** In progress\n**Owner:** Sam, Casey\n**Start:** 2027-01-04\n**Due:** 2027-01-08\n\nAt the Monday meeting.\n\n### Not a task\n\n## Buy a timer\n'

describe('tasks.md', () => {
  it('reads each heading as a task, and fills in what it doesn’t say', () => {
    expect(readTasks(FILE)).toEqual([
      { title: 'Ask the baker', status: 'in-progress', owners: ['Sam', 'Casey'], start: '2027-01-04', due: '2027-01-08', description: 'At the Monday meeting.\n\n### Not a task' },
      { title: 'Buy a timer', status: 'to-do', owners: [], start: null, due: null, description: '' },
    ])
  })
  it('changes one task and leaves the rest as it was written', () => {
    const [ask, buy] = readTasks(FILE)
    const next = changeTask(FILE, buy, { ...buy, status: 'complete' })!
    expect(next.slice(0, next.indexOf('## Buy'))).toBe(FILE.slice(0, FILE.indexOf('## Buy')))
    expect(readTasks(next)).toEqual([ask, { ...buy, status: 'complete' }])
    expect(readTasks(changeTask(next, ask, null)!)).toHaveLength(1)
  })
  it('doesn’t guess when the task changed since it was read', () => {
    const [ask] = readTasks(FILE)
    expect(changeTask(FILE.replace('In progress', 'Complete'), ask, null)).toBeNull()
  })
  it('starts a new file', () => {
    const [task] = readTasks(FILE)
    expect(readTasks(changeTask(newTasks('Ovens'), null, task)!)).toEqual([task])
  })
  it('keeps notes under the details, and reads them back', () => {
    const [ask, buy] = readTasks(FILE)
    const once = addNote(buy, { date: '2027-01-05', by: 'Sam', text: 'Found one.\n## Twelve dollars' })
    const twice = addNote(once, { date: '2027-01-06', by: 'Casey', text: 'Bought it.' })
    const written = changeTask(FILE, buy, twice)!
    expect(readTasks(written)).toEqual([ask, twice])
    expect(splitNotes(twice.description)).toMatchObject({ details: '', notes: '- **2027-01-05, Sam:** Found one.\n  ## Twelve dollars\n- **2027-01-06, Casey:** Bought it.' })
    const [changed] = readTasks(writeTask({ ...twice, description: splitNotes(twice.description).join('A loud one.') }))
    expect(changed.description.startsWith('A loud one.\n\n### Notes\n\n- **2027-01-05')).toBe(true)
  })
  it('tells two tasks with the same title apart, and puts complete ones last', () => {
    const [ask] = readTasks(FILE)
    const done = { ...ask, status: 'complete' as const }
    expect(taskKeys([ask, done])).toEqual(['Ask the baker', 'Ask the baker (2)'])
    expect(openFirst([done, ask])).toEqual([ask, done])
  })
  it('is late after its due date, unless it’s complete', () => {
    const [task] = readTasks(FILE)
    expect([isLate(task, '2027-01-08'), isLate(task, '2027-01-09'), isLate({ ...task, status: 'complete' }, '2027-01-09')]).toEqual([false, true, false])
  })
})

describe('statuses', () => {
  it('reads back each of its own names', () => { for (const id of STATUSES) expect(readStatus(STATUS[id])).toBe(id) })
  it.each([['Proposed', 'to-shape'], ['Planned', 'to-do'], ['Done', 'complete'], ['Completed', 'complete'], ['in review', 'in-review'], ['Paused', 'paused']])('understands the older “%s”', (written, id) => {
    expect(readStatus(written)).toBe(id)
  })
})

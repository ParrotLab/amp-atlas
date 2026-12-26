import type { RunEvent } from '../../shared/api/types'
import { toolName } from '../utils/runWords'

export interface Step {
  id: string
  at: string
  title: string
  /** More about it, in smaller words. Can be long. */
  detail: string
  tone: 'plain' | 'problem' | 'asked'
}

/** What an agent does with Atlas itself, in words. */
const ATLAS_TOOLS: Record<string, { title: string; tone?: Step['tone'] }> = {
  ask_for_review: { title: 'Asked for a draft to be reviewed', tone: 'asked' },
  ask_for_approval: { title: 'Asked for approval', tone: 'asked' },
  ask_question: { title: 'Asked a question', tone: 'asked' },
  hand_over_task: { title: 'Handed over something to do', tone: 'asked' },
  notify: { title: 'Told someone' },
  report_step: { title: 'Started the next step' },
  report_result: { title: 'Said how the approved action went' },
  finish_run: { title: 'Said how the work went' },
}

const LONGEST = 400

/** Its first line, then the rest. A very long line is split between words, so nothing is shown twice. */
function said(text: string): Pick<Step, 'title' | 'detail'> {
  const [first, ...more] = text.trim().split('\n')
  const line = first.replace(/^#+\s*|\*\*/g, '').trim()
  const rest = more.join('\n').trim()
  if (line.length <= LONGEST) return { title: line, detail: rest }
  const space = line.lastIndexOf(' ', LONGEST)
  const cut = space > 0 ? space : LONGEST
  return { title: `${line.slice(0, cut)}…`, detail: `…${line.slice(cut).trim()}${rest && `\n\n${rest}`}` }
}

/** A session's events as the steps a person would care about. The full session is in the Claude Console. */
export function stepsOf(events: RunEvent[]): Step[] {
  const steps: (Step & { key?: string; times?: number })[] = []
  let asked = false
  for (const e of events) {
    const base = { id: e.id, at: e.at, detail: '', tone: 'plain' as Step['tone'] }
    if (e.type === 'request') {
      steps.push(asked ? { ...base, title: 'Got an answer', detail: e.text } : steps.length ? { ...base, title: 'Picked up again', detail: e.text } : { ...base, title: 'Started', detail: e.text })
      asked = true
    } else if (e.type === 'message') {
      if (e.text.trim()) steps.push({ ...base, ...said(e.text) })
    } else if (e.type === 'tool') {
      const own = ATLAS_TOOLS[e.tool ?? '']
      const last = steps.at(-1)
      if (own) steps.push({ ...base, title: own.title, tone: own.tone ?? 'plain' })
      else if (last?.key === e.tool) { last.times!++; last.title = `Used ${toolName(e.tool!)}, ${last.times} times` }
      else if (e.tool) steps.push({ ...base, title: `Used ${toolName(e.tool)}`, key: e.tool, times: 1 })
    } else if (e.type === 'tool_result') {
      if (e.failed) steps.push({ ...base, title: 'A tool didn’t work', detail: e.text, tone: 'problem' })
    } else if (e.type === 'error') steps.push({ ...base, title: 'Something went wrong', detail: e.text, tone: 'problem' })
    else if (e.type === 'retry') steps.push({ ...base, title: 'Tried again', detail: e.text, tone: 'problem' })
    else if (e.type === 'step') steps.push({ ...base, title: e.text })
    else if (e.type === 'status' && !['Working', 'Finished its turn'].includes(e.text)) steps.push({ ...base, title: e.text })
  }
  return steps.map(({ id, at, title, detail, tone }) => ({ id, at, title, detail, tone }))
}

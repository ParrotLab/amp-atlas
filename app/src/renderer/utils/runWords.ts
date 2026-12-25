import type { JobTrigger, RunStatus, RunSummary, RunType, ToolCall } from '../../shared/api/types'
import type { Playbook } from '../../shared/system/readSystem'
import type { AgentState } from '../ui/Shapes'
import type { PillTone } from '../ui/Pill'
import { toolNames } from './tools'

export const STATUS: Record<RunStatus, { label: string; tone: PillTone }> = {
  queued: { label: 'Queued', tone: 'neutral' },
  running: { label: 'Running', tone: 'brand' },
  waiting: { label: 'Waiting on a person', tone: 'info' },
  done: { label: 'Done', tone: 'good' },
  failed: { label: 'Failed', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  stopped_at_budget: { label: 'Stopped at budget', tone: 'gate' },
}
export const isOver = (status: RunStatus): boolean => !['queued', 'running', 'waiting'].includes(status)

const MODE = { autonomous: 'By itself', interactive: 'With a person' } as const
/** How a playbook runs, in a few words. */
export const howItRuns = (p: Playbook): string => p.kind === 'sop' ? 'A person follows it' : p.runMode ? MODE[p.runMode] : 'Not set'

export const TYPE: Record<RunType, string> = { agent_session: 'Agent session', prompt_step: 'Prompt step', script: 'Script' }

export const agentState = (status: RunStatus | undefined): AgentState =>
  status === 'running' ? 'running' : status === 'failed' || status === 'stopped_at_budget' ? 'failed' : 'idle'

const KNOWN: Record<string, string> = {
  slack: 'Slack', clickup: 'ClickUp', github: 'GitHub', gohighlevel: 'GoHighLevel', ghl: 'GoHighLevel', helpscout: 'Help Scout', n8n: 'n8n',
  airtable: 'Airtable', schedule: 'Schedule', atlas: 'Atlas',
}
/** An id in words: “order_desk” becomes “Order desk”. */
export function inWords(id: string): string {
  const words = id.replace(/[-_]+/g, ' ').trim()
  return KNOWN[id.toLowerCase()] ?? words.charAt(0).toUpperCase() + words.slice(1)
}

export const startedBy = ({ kind, id, name }: RunSummary['startedBy']): string =>
  kind === 'system' ? (id === 'schedule' ? 'A schedule' : inWords(id ?? 'atlas')) : name ?? (kind === 'person' ? 'Someone' : 'An agent')

/** “claude-opus-5-6” becomes “Claude Opus 5.6”. */
export function modelName(id: string): string {
  const [, family, version] = /^claude-([a-z]+)-(\d+(?:-\d{1,2})?)(?:-\d{8})?$/.exec(id) ?? []
  return family ? `Claude ${family.charAt(0).toUpperCase()}${family.slice(1)} ${version.replace('-', '.')}` : id
}

/** Small amounts keep their cents. */
export const money = (usd: number): string =>
  usd > 0 && usd < 0.01 ? 'Less than $0.01' : usd.toLocaleString('en-US', { style: 'currency', currency: 'USD', ...(usd >= 100 || Number.isInteger(usd) ? { maximumFractionDigits: 0 } : {}) })

/** A tool's name for people: “mcp__desk_mail__send” is “Desk mail”, and “send_reply” is “Send reply”. */
export const toolName = (tool: string): string => {
  const [name] = toolNames([tool])
  return KNOWN[name.replace(/\s+/g, '').toLowerCase()] ?? (name === tool ? inWords(tool) : name)
}

const DID: Record<NonNullable<ToolCall['effect']>, string> = { read: 'Read something with', change: 'Changed something with', send: 'Sent something with', delete: 'Deleted something with', pay: 'Paid with' }
/** What a tool call did, when it didn't say so itself. */
export const whatHappened = ({ summary, effect, tool }: ToolCall): string => summary || `${effect ? DID[effect] : 'Used'} ${toolName(tool)}`

export const OUTCOME: Record<ToolCall['outcome'], { label: string; tone: PillTone }> = {
  started: { label: 'Started', tone: 'neutral' },
  worked: { label: 'Done', tone: 'good' },
  failed: { label: 'Failed', tone: 'bad' },
  stopped: { label: 'Stopped by limit', tone: 'gate' },
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const list = (words: string[]): string => words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
const at = (hour: number, minute: number): string => `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`

/** The numbers in one part of a schedule, or null for anything fancier than a list and ranges. */
function numbers(part: string, max: number): number[] | null {
  const all: number[] = []
  for (const piece of part.split(',')) {
    const [, from, to] = /^(\d+)(?:-(\d+))?$/.exec(piece) ?? []
    if (!from || Number(to ?? from) > max || Number(to ?? from) < Number(from)) return null
    for (let n = Number(from); n <= Number(to ?? from); n++) all.push(n)
  }
  return all
}

/** A cron schedule in words. The ones people rarely write are shown as they are. */
export function scheduleWords(schedule: string): string {
  const asIs = `On a schedule (${schedule})`
  const parts = schedule.trim().split(/\s+/)
  if (parts.length !== 5) return asIs
  const [minute, hour, date, month, weekday] = parts
  if (month !== '*') return asIs
  const every = /^\*\/(\d+)$/
  const plainDays = date === '*' && weekday === '*'
  if (plainDays && hour === '*') {
    if (minute === '*') return 'Every minute'
    if (every.test(minute)) return `Every ${every.exec(minute)![1]} minutes`
    return /^\d+$/.test(minute) ? (minute === '0' ? 'Every hour' : `Every hour, at ${minute} past`) : asIs
  }
  if (plainDays && every.test(hour) && /^\d+$/.test(minute)) return `Every ${every.exec(hour)![1]} hours`

  const hours = numbers(hour, 23)
  const minutes = numbers(minute, 59)
  if (!hours || minutes?.length !== 1) return asIs
  const times = list(hours.map(h => at(h, minutes[0])))
  if (plainDays) return `Every day, ${times}`
  if (date === '*') {
    const named = weekday.replace(/\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*/gi, d => String(DAYS.findIndex(n => n.toLowerCase().startsWith(d.slice(0, 3).toLowerCase()))))
    const days = numbers(named, 7)?.map(d => d % 7)
    if (!days) return asIs
    const key = [...new Set(days)].sort().join('')
    if (key === '0123456') return `Every day, ${times}`
    return `${key === '12345' ? 'Weekdays' : key === '06' ? 'Weekends' : list([...new Set(days)].map(d => `${DAYS[d]}s`))}, ${times}`
  }
  const dates = weekday === '*' ? numbers(date, 31) : null
  return dates ? `Day ${list(dates.map(String))} of each month, ${times}` : asIs
}

const zoneName = (timeZone: string): string => {
  try { return new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortGeneric' }).formatToParts().find(p => p.type === 'timeZoneName')?.value ?? timeZone } catch { return timeZone }
}

/** What starts a job, in words. The time zone is only there when it isn't this computer's. */
export function startsWhen(trigger: JobTrigger): string {
  if ('manual' in trigger) return 'When someone starts it'
  if ('event' in trigger) return `When ${inWords(trigger.event)} asks for it`
  const here = zoneName(Intl.DateTimeFormat().resolvedOptions().timeZone)
  const there = zoneName(trigger.timeZone)
  return `${scheduleWords(trigger.schedule)}${there === here ? '' : ` ${there}`}`
}

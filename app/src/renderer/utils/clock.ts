import { count } from './when'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const sameDay = (a: Date, b: Date): boolean => a.toDateString() === b.toDateString()
export const startOfDay = (now = new Date()): Date => new Date(now.getFullYear(), now.getMonth(), now.getDate())
export const daysAgo = (days: number, now = new Date()): Date => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days)
/** A date as the server wants it, in this computer's time zone. */
export const asDay = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const clock = (at: string | Date): string => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const monthDay = (d: Date, now: Date): string => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) })

/** “9:41 AM” today, “Mon 4:20 PM” this week, or “Dec 3, 4:20 PM”. */
export function clockDay(at: string, now = new Date()): string {
  const d = new Date(at)
  if (sameDay(d, now)) return clock(d)
  const near = Math.abs(startOfDay(now).getTime() - startOfDay(d).getTime()) < 6.5 * DAY
  return near ? `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${clock(d)}` : `${monthDay(d, now)}, ${clock(d)}`
}

/** “Today”, “Yesterday” or “Monday, Dec 21”. */
export function dayName(d: Date, now = new Date()): string {
  return sameDay(d, now) ? 'Today' : sameDay(d, daysAgo(1, now)) ? 'Yesterday' : `${d.toLocaleDateString('en-US', { weekday: 'long' })}, ${monthDay(d, now)}`
}

/** “Today, 7:00 PM”, “Tomorrow, 6:00 AM”, or the same as clockDay for other days. */
export function dayClock(at: string, now = new Date()): string {
  const d = new Date(at)
  const day = sameDay(d, now) ? 'Today' : sameDay(d, daysAgo(-1, now)) ? 'Tomorrow' : sameDay(d, daysAgo(1, now)) ? 'Yesterday' : ''
  return day ? `${day}, ${clock(d)}` : clockDay(at, now)
}

/** “25 minutes ago”, “3 hours ago”, “yesterday”, “Dec 3”. */
export function ago(at: string, now = new Date()): string {
  const d = new Date(at)
  const past = now.getTime() - d.getTime()
  if (past < MINUTE) return 'just now'
  if (past < HOUR) return `${count(Math.floor(past / MINUTE), 'minute')} ago`
  if (past < DAY && (sameDay(d, now) || past < 12 * HOUR)) return `${count(Math.floor(past / HOUR), 'hour')} ago`
  const days = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / DAY)
  return days === 1 ? 'yesterday' : days < 21 ? `${days} days ago` : monthDay(d, now)
}

/** The same in the space beside a title: “25m”, “3h”, “Fri”, “Dec 3”. */
export function agoShort(at: string, now = new Date()): string {
  const d = new Date(at)
  const past = now.getTime() - d.getTime()
  if (past < MINUTE) return 'now'
  if (past < HOUR) return `${Math.floor(past / MINUTE)}m`
  if (past < DAY && (sameDay(d, now) || past < 12 * HOUR)) return `${Math.floor(past / HOUR)}h`
  return past < 6.5 * DAY ? d.toLocaleDateString('en-US', { weekday: 'short' }) : monthDay(d, now)
}

/** When something is due: “today, 5:00 PM”, “tomorrow”, “2 days late”. */
export function due(at: string, now = new Date()): { text: string; late: boolean } {
  const d = new Date(at)
  const days = Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / DAY)
  if (d < now) return { text: days === 0 ? `Was due at ${clock(d)}` : `${count(-days, 'day')} late`, late: true }
  return { text: days === 0 ? `Due today, ${clock(d)}` : days === 1 ? 'Due tomorrow' : `Due ${days < 7 ? d.toLocaleDateString('en-US', { weekday: 'long' }) : monthDay(d, now)}`, late: false }
}

/** “3 sec”, “4 min”, “1 hr 5 min”. */
export function took(from: string, to: string | null, now = new Date()): string {
  const seconds = Math.max(0, Math.round(((to ? new Date(to) : now).getTime() - new Date(from).getTime()) / 1000))
  if (seconds < 60) return `${seconds} sec`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours >= 48) return count(Math.round(hours / 24), 'day')
  return minutes % 60 ? `${hours} hr ${minutes % 60} min` : `${hours} hr`
}

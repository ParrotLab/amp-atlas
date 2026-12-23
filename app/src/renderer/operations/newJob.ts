import yaml from 'js-yaml'
import { slugify } from '../utils/scaffold'

export type Starts = 'person' | 'daily' | 'weekdays' | 'weekly' | 'app'

export interface NewJob {
  name: string
  description: string
  /** Empty when Atlas runs the playbooks itself, without one of the system's agents. */
  agent: string
  playbooks: string[]
  starts: Starts
  /** As in 09:00. */
  time: string
  /** 0 is Sunday. */
  weekday: string
  /** The app that asks for it, such as helpdesk. */
  app: string
  owner: string
  project: string
  budget: string
  /** How long a person would take to do one run, in minutes. */
  minutes: string
  /** What an hour of that person costs, in dollars. */
  hourly: string
  retries: string
}

export const jobPath = (name: string): string | null => slugify(name) ? `jobs/${slugify(name)}.yaml` : null

/** What's still missing, or null when the job can be made. */
export function missingFrom(job: NewJob, needsProject = false): string | null {
  if (!jobPath(job.name)) return 'Give it a name.'
  if (!job.playbooks.length) return 'Choose at least one playbook.'
  if (job.starts === 'app' && !slugify(job.app)) return 'Say which app asks for it.'
  if (['daily', 'weekdays', 'weekly'].includes(job.starts) && !/^\d\d:\d\d$/.test(job.time)) return 'Choose a time.'
  if (!job.owner) return 'Choose who owns it.'
  if (needsProject && !job.project) return 'Choose the project it’s for.'
  if (job.budget && !(Number(job.budget) > 0)) return 'The budget should be more than 0.'
  if (job.minutes && !(Number(job.minutes) >= 0)) return 'The minutes can’t be less than 0.'
  if (job.hourly && !(Number(job.hourly) >= 0)) return 'The cost of an hour can’t be less than 0.'
  return null
}

function trigger(job: NewJob, timeZone: string): object {
  if (job.starts === 'person') return { manual: true }
  if (job.starts === 'app') return { event: slugify(job.app) }
  const [hour, minute] = job.time.split(':').map(Number)
  const days = { daily: '*', weekdays: '1-5', weekly: job.weekday }[job.starts]
  return { schedule: `${minute} ${hour} * * ${days}`, timezone: timeZone }
}

/** The job's file, as the company's server reads it. */
export function jobFile(job: NewJob, timeZone: string): string {
  return yaml.dump({
    name: job.name.trim(),
    ...(job.description.trim() && { description: job.description.trim() }),
    ...(job.agent && { agent: job.agent }),
    playbooks: job.playbooks,
    trigger: trigger(job, timeZone),
    owner: job.owner,
    ...(job.project && { project: job.project }),
    ...(job.budget && { budget_usd: Number(job.budget) }),
    ...(job.minutes && { human_minutes_saved: Number(job.minutes) }),
    ...(job.hourly && { human_hourly_cost_usd: Number(job.hourly) }),
    ...(Number(job.retries) > 0 && { retries: Number(job.retries) }),
  }, { lineWidth: -1 })
}

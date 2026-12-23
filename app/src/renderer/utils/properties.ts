import type { System } from '../../shared/system/readSystem'
import { readUpdated } from '../../shared/system/updated'
import type { FileDescription } from './describeFile'
import { friendlyFileName } from './naming'

type Data = Record<string, unknown>
export interface Chip { name: string; value: string }

export const asText = (value: unknown): string => typeof value === 'string' ? value.trim() : typeof value === 'number' || typeof value === 'boolean' ? String(value) : ''
const slug = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const sentence = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1)

/** Older files call it “sub-pillar”. A file keeps the name it already uses. */
export const subSystemKey = (data: Data): string => !('sub-system' in data) && 'sub-pillar' in data ? 'sub-pillar' : 'sub-system'

/** The sub-system a file says it's in, as the system's own id when it's one of those. */
export function readSubSystem(data: Data, system?: System): string {
  const value = asText(data[subSystemKey(data)])
  return system?.subSystems.find(s => s.id === slug(value) || slug(s.name) === slug(value))?.id ?? value
}

export const statusLabel = (status: string): string => status === 'Not Yet Graded' ? 'Not yet graded' : sentence(status)

/** “2026-10-28 (Casey)” becomes “Oct 28 · Casey”. */
export function updatedLabel(value: unknown, now = new Date()): string {
  const updated = readUpdated(value)
  if (!updated) return asText(value)
  const [year, month, day] = updated.date.split('-').map(Number)
  const date = new Date(year, month - 1, day).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', ...(year === now.getFullYear() ? {} : { year: 'numeric' }),
  })
  return updated.by ? `${date} · ${updated.by}` : date
}

/** The few properties worth seeing at a glance. */
export function readChips(data: Data, about: FileDescription, system?: System): { chips: Chip[]; description: string } {
  const isPlaybook = about.type === 'Playbook' || about.type === 'SOP'
  const subSystem = readSubSystem(data, system)
  const inList = system?.subSystems.find(s => s.id === subSystem)
  const runMode = asText(data['run-mode'])
  const all: Chip[] = [
    { name: 'Sub-system', value: inList?.name ?? (subSystem ? friendlyFileName(subSystem) : about.subSystem?.name ?? '') },
    { name: 'Run mode', value: sentence(/^\w*/.exec(runMode)![0]) },
    { name: 'Status', value: statusLabel(asText(data.status) || (isPlaybook ? 'Not Yet Graded' : '')) },
    { name: 'Updated', value: updatedLabel(data['last-updated']) },
  ]
  return { chips: all.filter(c => c.value), description: asText(data.description) }
}

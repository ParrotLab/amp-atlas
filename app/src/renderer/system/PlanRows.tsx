import { ANSWERS, BREAKTHROUGH_STATUS, breakthroughId, STAGES, STATUS } from '../../shared/planning/planning'
import { findProjects } from '../../shared/work/work'
import Select from '../components/Select'
import { asText } from '../utils/properties'
import { Row } from './PropertyRow'

export type PlanKind = 'project' | 'breakthrough'

/** Whether a document is where a project or breakthrough keeps its properties. */
export const planOf = (path: string, files: string[]): PlanKind | undefined =>
  breakthroughId(path) ? 'breakthrough' : /(^|\/)projects\//.test(path) && findProjects(files).some(p => p.open === path) ? 'project' : undefined

interface Field { key: string; label: string; hint?: string; type?: 'date'; options?: string[] }
const FIELDS: Record<PlanKind, Field[]> = {
  project: [
    { key: 'status', label: 'Status', options: Object.values(STATUS) },
    { key: 'description', label: 'Description', hint: 'What it is, in a sentence' },
    { key: 'owner', label: 'Owner', hint: 'More than one? Put a comma between them.' },
    { key: 'breakthrough', label: 'Breakthrough', hint: 'Its name, if this is part of one' },
    { key: 'stage', label: 'Stage', options: STAGES },
    { key: 'started', label: 'Start', type: 'date' },
    { key: 'ends', label: 'End', type: 'date', hint: 'Need more time? Change the date, and say why in the project’s updates.' },
  ],
  breakthrough: [
    { key: 'status', label: 'Status', options: Object.values(BREAKTHROUGH_STATUS) },
    { key: 'order', label: 'Order', hint: '1 comes first on the Planning page' },
    { key: 'owners', label: 'Owners', hint: 'More than one? Put a comma between them.' },
    { key: 'quarter', label: 'Quarter', hint: 'Like Q1 2027' },
    { key: 'next-check', label: 'Next check', type: 'date' },
    { key: 'metric', label: 'Metric', hint: 'A number Atlas measures, like gtm/mq-booked-calls. It keeps “Now” up to date.' },
    { key: 'answer', label: 'Answer so far', hint: 'When it’s a question, not a number', options: ANSWERS },
    { key: 'now', label: 'Now', hint: 'Like 72%. Leave it out when there’s a metric.' },
    { key: 'target', label: 'Target', hint: 'Like 80%' },
    { key: 'by', label: 'By', type: 'date' },
    { key: 'measure', label: 'What it counts', hint: 'And where it comes from' },
  ],
}
/** Files write both “owner” and “owners”. A file keeps the word it already uses. */
const keyIn = (key: string, data: Record<string, unknown>): string => {
  const other = key === 'owner' ? 'owners' : key === 'owners' ? 'owner' : key
  return !(key in data) && other in data ? other : key
}
export const planKeys = (kind: PlanKind, data: Record<string, unknown>): string[] => FIELDS[kind].map(f => keyIn(f.key, data))

/** What Planning shows about a project or breakthrough. All of it is here, so nothing has to be written by hand. */
export default function PlanRows({ kind, data, readOnly, onSet }: { kind: PlanKind; data: Record<string, unknown>; readOnly: boolean; onSet: (key: string, value: string) => void }) {
  return FIELDS[kind].map(({ key: usual, label, hint, type, options }) => {
    const key = keyIn(usual, data)
    const value = Array.isArray(data[key]) ? data[key].join(', ') : asText(data[key])
    return (
      <Row key={key} label={label} hint={readOnly ? undefined : hint}>
        {options
          ? <Select label={label} value={value} disabled={readOnly} options={!value || options.includes(value) ? options : [value, ...options]} onChange={v => onSet(key, v)} />
          // A date with something written after it stays as it is.
          : <input className="prop-input" type={type && (!value || /^\d{4}-\d{2}-\d{2}$/.test(value)) ? type : 'text'} aria-label={label} value={value} disabled={readOnly} onChange={e => onSet(key, e.target.value)} />}
      </Row>
    )
  })
}

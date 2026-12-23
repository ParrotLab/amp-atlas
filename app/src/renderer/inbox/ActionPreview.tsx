import { inWords } from '../utils/runWords'

type Value = unknown
export type Input = Record<string, Value>

const isList = (v: Value): v is (string | number)[] => Array.isArray(v) && v.every(i => typeof i === 'string' || typeof i === 'number')
const isLong = (v: Value): v is string => typeof v === 'string' && (v.includes('\n') || v.length > 120)
/** Atlas can offer a box for these. Anything else is shown, and can only be sent back. */
export const canEdit = (v: Value): boolean => ['string', 'number', 'boolean'].includes(typeof v) || (Array.isArray(v) && v.every(i => typeof i === 'string'))

function shown(v: Value): string {
  if (v === null || v === undefined || v === '') return 'Nothing'
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (isList(v)) return v.length ? v.join(', ') : 'Nothing'
  return typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v)
}

function Box({ name, value, onChange }: { name: string; value: Value; onChange: (value: Value) => void }) {
  const label = inWords(name)
  if (typeof value === 'boolean') return <input type="checkbox" aria-label={label} checked={value} onChange={e => onChange(e.target.checked)} />
  if (typeof value === 'number') return <input className="input" type="number" aria-label={label} value={value} onChange={e => { if (e.target.value !== '') onChange(Number(e.target.value)) }} />
  if (Array.isArray(value)) return <textarea className="input" aria-label={`${label}, one on each line`} rows={Math.min(8, value.length + 1)} value={value.join('\n')} onChange={e => onChange(e.target.value.split('\n'))} />
  return <input className="input" aria-label={label} value={String(value)} onChange={e => onChange(e.target.value)} />
}

/**
 * Exactly what the agent will send: the short parts on top, the message itself under them. Every
 * part is here, because a person is about to approve all of it.
 */
export default function ActionPreview({ input, original, editable, onChange }: {
  input: Input
  /** What the agent wrote. It decides what each part looks like, so a box doesn't change shape while someone types. */
  original: Input
  /** The parts that can be changed right now. */
  editable: string[]
  onChange: (key: string, value: Value) => void
}) {
  const keys = Object.keys(original)
  const long = keys.filter(k => isLong(original[k]) || (typeof original[k] === 'object' && original[k] !== null && !isList(original[k])))
  const short = keys.filter(k => !long.includes(k))
  const boxFor = (k: string) => editable.includes(k) && canEdit(original[k])
  const box = (k: string) => (
    isLong(original[k])
      ? <textarea className="input" aria-label={inWords(k)} rows={12} value={String(input[k])} onChange={e => onChange(k, e.target.value)} />
      : <Box name={k} value={input[k]} onChange={v => onChange(k, v)} />
  )
  return (
    <div className="preview" aria-label="What will be sent">
      {short.length > 0 && (
        <dl>
          {short.map(k => <div key={k}><dt>{inWords(k)}</dt><dd>{boxFor(k) ? box(k) : shown(input[k])}</dd></div>)}
        </dl>
      )}
      {long.map(k => (
        <div key={k} className="preview-body">
          {long.length > 1 && <h3>{inWords(k)}</h3>}
          {boxFor(k) ? box(k) : typeof original[k] === 'string' ? <p>{shown(input[k])}</p> : <pre>{shown(input[k])}</pre>}
        </div>
      ))}
      {keys.length === 0 && <p className="card-empty">The agent didn’t add any details.</p>}
    </div>
  )
}

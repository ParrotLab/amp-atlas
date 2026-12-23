import type { Step } from './stepsOf'
import { clockDay } from '../utils/clock'
import './Operations.css'

/** What happened, one line for each thing, with the long parts folded away. */
export default function Steps({ steps, dots }: { steps: Step[]; dots?: boolean }) {
  return (
    <ol className={`timeline${dots ? ' dots' : ''}`}>
      {steps.map(s => (
        <li key={s.id}>
          <time dateTime={s.at}>{clockDay(s.at)}</time>
          {dots && <span className={`dot ${s.tone}`} aria-hidden="true" />}
          <div>
            {s.detail.length > 160 || s.detail.includes('\n')
              ? <details><summary>{s.title}</summary><p>{s.detail}</p></details>
              : <><span>{s.title}</span>{s.detail && <small>{s.detail}</small>}</>}
          </div>
        </li>
      ))}
    </ol>
  )
}

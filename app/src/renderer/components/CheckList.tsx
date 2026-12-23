import type { ReactNode } from 'react'
import type { DraftRead } from '../../shared/api/ask'
import type { Check } from '../../shared/drafts/submitCheck'
import type { PrivateThing } from '../../shared/guardrails/findPrivate'
import type { System } from '../../shared/system/readSystem'
import { nameOf } from '../utils/submitDraft'
import './CheckList.css'

const ABOUT: Record<DraftRead['notes'][number]['about'], string> = { brand: 'Brand voice', meaning: 'Changes what it does', risk: 'Could do harm' }
/** What could go wrong comes first. */
const KINDS = ['risk', 'meaning', 'brand'] as const

interface CheckListProps {
  checks: Check[]
  found: PrivateThing[]
  system?: System
  /** Claude's read of the draft. Left out when there's no server to ask. */
  read?: DraftRead | null
  onOpenFile?: (path: string) => void
  /** What has to be fixed is already spelled out above the list. */
  brief?: boolean
}

const Line = ({ state, children }: { state: 'good' | 'warn' | 'stop'; children: ReactNode }) => (
  <li className={`check-line ${state}`}><span role="img" aria-label={{ good: 'Fine', warn: 'Look at this', stop: 'Has to be fixed' }[state]}>{state === 'good' ? '✓' : '!'}</span><div>{children}</div></li>
)

/** What Atlas and Claude noticed in a draft, for whoever sends it and whoever approves it. */
export default function CheckList({ checks, found, system, read, onOpenFile, brief }: CheckListProps) {
  const file = (path: string) => onOpenFile
    ? <button type="button" onClick={() => onOpenFile(path)}>{nameOf(path, system)}</button>
    : <b title={path}>{nameOf(path, system)}</b>
  const keys = found.filter(t => t.level === 'key')
  const toCheck = found.filter(t => t.level === 'check')
  return (
    <ul className="check-list">
      {checks.map(c => (
        <Line key={c.about} state={!c.problems.length ? 'good' : c.blocks ? 'stop' : 'warn'}>
          {c.about}
          {!(brief && c.blocks) && c.problems.slice(0, 3).map(p => <small key={p.file}>{file(p.file)}: {p.message}</small>)}
          {!(brief && c.blocks) && c.problems.length > 3 && <small>And {c.problems.length - 3} more {c.problems.length === 4 ? 'file' : 'files'}.</small>}
        </Line>
      ))}
      <Line state={keys.length ? 'stop' : toCheck.length ? 'warn' : 'good'}>
        {found.length ? 'Something may be private' : 'No keys or private details'}
        {!brief && keys.slice(0, 4).map((t, i) => <small key={`key${i}`}>{file(t.file)}, line {t.line}: {t.what}.</small>)}
        {toCheck.slice(0, 4).map((t, i) => <small key={i}>{file(t.file)}, line {t.line}: looks like {t.what}. Does everyone who can open this system need it?</small>)}
        {toCheck.length > 4 && <small>And {toCheck.length - 4} more.</small>}
      </Line>
      {read && (read.working
        ? <li className="check-line reading" role="status"><span aria-hidden="true" /><div>Claude is reading it for brand voice and anything risky…</div></li>
        : read.error
          ? <Line state="warn">Claude couldn’t read this draft<small>{read.error}</small></Line>
          : read.notes.length
            ? (
              <li className="claude-notes">
                <h3>Claude’s notes</h3>
                <p>Claude compared this draft with the Live Version. These are only for you to consider, and none of them stop it from being published.</p>
                {KINDS.map(kind => {
                  const notes = read.notes.filter(n => n.about === kind)
                  return notes.length > 0 && (
                    <section key={kind}>
                      <h4>{ABOUT[kind]}</h4>
                      <ul>{notes.map((n, i) => <li key={i}>{n.path && <>{file(n.path)}: </>}{n.message}</li>)}</ul>
                    </section>
                  )
                })}
              </li>
            )
            : <Line state="good">Claude found nothing off-brand or risky</Line>)}
    </ul>
  )
}

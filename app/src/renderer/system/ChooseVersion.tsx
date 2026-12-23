import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Clash, ClashChoice, ClashFile } from '../../shared/drafts/liveUpdate'
import Button from '../components/Button'
import { useToast } from '../components/Toast'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { joinParts, readParts, type ClashPart } from '../utils/clashParts'
import { relativeTime } from '../utils/pullStatus'
import './ChooseVersion.css'

interface ChooseVersionProps {
  /** The draft's folder. */
  folder: string
  draftName: string
  systemName: string
  /** Shown when the draft is up to date, with what to do next. */
  doneMessage: string
  onClose: () => void
}

type Side = 'published' | 'yours' | 'both'
interface Question { file: ClashFile; part?: ClashPart }
interface Answer { side: Side; text?: string }

/** What people call a file: a playbook is named after its folder. */
export function fileTitle(path: string): string {
  const parts = path.split('/')
  const name = parts.pop()!
  return name === 'SKILL.md' && parts.length ? parts.pop()! : name.replace(/\.md$/, '')
}

/** A file is asked about part by part, or whole when one side deleted it or it isn't text. */
function questionsFor(file: ClashFile): Question[] {
  if (!file.isText || file.published === null || file.yours === null) return [{ file }]
  return readParts(file).flatMap(piece => typeof piece === 'string' ? [] : [{ file, part: piece }])
}

const textOf = (part: ClashPart, side: Side) => side === 'both' ? part.both?.text ?? part.yours : part[side]

function choicesFrom(clash: Clash, questions: Question[], answers: Answer[]): ClashChoice[] {
  return clash.files.map(file => {
    const mine = questions.flatMap((q, i) => q.file === file ? [{ q, a: answers[i] }] : [])
    if (mine.length === 1 && !mine[0].q.part) return { path: file.path, keep: mine[0].a.side === 'published' ? 'published' : 'yours' }
    return { path: file.path, text: joinParts(readParts(file), mine.map(({ q, a }) => a.text ?? textOf(q.part!, a.side))) }
  })
}

/** Two people changed the same part. The person decides each one, then the draft is up to date. */
export default function ChooseVersion({ folder, draftName, systemName, doneMessage, onClose }: ChooseVersionProps) {
  const { showToast } = useToast()
  const [clash, setClash] = useState<Clash>()
  const [questions, setQuestions] = useState<Question[]>([])
  const [answers, setAnswers] = useState<Answer[]>([])
  const [at, setAt] = useState(0)
  const [side, setSide] = useState<Side>('yours')
  const [typed, setTyped] = useState<string>()   // set while editing the text by hand
  const [problem, setProblem] = useState('')
  const [finishing, setFinishing] = useState(false)
  const close = useRef(onClose)
  close.current = onClose

  const show = useCallback((list: Question[], index: number, answer?: Answer) => {
    setAt(index)
    setSide(answer?.side ?? (list[index]?.part?.both ? 'both' : 'yours'))
    setTyped(answer?.text)
  }, [])

  const load = useCallback(async () => {
    const r = await window.api.drafts.clash(folder)
    if (!r.ok || !r.clash) { setProblem(r.error ?? 'Atlas couldn’t open the two versions.'); return }
    if (r.clash.files.length === 0) { close.current(); return }
    const list = r.clash.files.flatMap(questionsFor)
    setClash(r.clash); setQuestions(list); setAnswers([])
    show(list, 0)
  }, [folder, show])
  useEffect(() => { void load() }, [load])

  const finish = async (all: Answer[]) => {
    if (!clash) return
    setFinishing(true)
    setProblem('')
    const r = await window.api.drafts.settle(folder, { live: clash.live, draft: clash.draft }, choicesFrom(clash, questions, all))
    setFinishing(false)
    if (r.ok) { showToast(doneMessage); onClose(); return }
    setProblem(r.changedAgain ? r.error! : 'Atlas couldn’t finish the update. Your draft is unchanged. Try again.')
    if (r.changedAgain) await load()
  }

  const question = questions[at]
  /** Keep what's chosen here and go to another part. After the last one the update finishes. */
  const go = (to: number) => {
    const all = [...answers]
    all[at] = { side, text: typed }
    setAnswers(all)
    if (to < questions.length) show(questions, to, all[to])
    else void finish(all)
  }

  const frame = (children: ReactNode) => (
    <main className="choose-version">
      <PageHeader
        title="Two people changed the same part"
        subtitle={<>Your draft <b>{draftName}</b> · {systemName}</>}
        status={<Pill tone="good">Your draft is safe</Pill>}
      />
      {problem && <p className="choose-problem" role="alert">{problem}</p>}
      {children}
    </main>
  )
  // Every overlap can turn out to be the same change on both sides. Then there is nothing to ask.
  if (clash && questions.length === 0) return frame(
    <div className="choose-actions">
      <Button variant="ghost" onClick={onClose}>Not now</Button>
      <Button variant="primary" disabled={finishing} onClick={() => finish([])}>Update my draft</Button>
    </div>,
  )
  if (!question) return frame(problem
    ? <div className="choose-actions"><Button onClick={onClose}>Back to my draft</Button></div>
    : <p className="choose-loading">Reading both versions…</p>)

  const { file, part } = question
  const who = file.publishedBy || 'Someone'
  const when = file.publishedAt ? ` · ${relativeTime(Date.parse(file.publishedAt), Date.now())}` : ''
  const cards: { side: Side; title: string; note: string; body: ReactNode }[] = part
    ? [
      { side: 'published', title: 'Published version', note: `${who}${when}`, body: part.published.trim() || <i>This part was removed.</i> },
      { side: 'yours', title: 'Your version', note: 'You', body: part.yours.trim() || <i>You removed this part.</i> },
      ...(part.both ? [{
        side: 'both' as const, title: part.both.how === 'together' ? 'Both changes together' : 'Both, one after the other',
        note: 'By Atlas', body: part.both.text.trim(),
      }] : []),
    ]
    : [
      { side: 'published', title: 'Published version', note: `${who}${when}`, body: file.published === null ? <i>{who} deleted this file.</i> : <i>Use the published file.</i> },
      { side: 'yours', title: 'Your version', note: 'You', body: file.yours === null ? <i>You deleted this file.</i> : <i>Keep your file.</i> },
    ]
  const last = at + 1 === questions.length
  const picked = typed !== undefined ? 'my text' : side === 'published' ? 'the published version' : side === 'yours' ? 'my version' : 'both'

  return frame(
    <>
      <section className="choose-card">
        <p>
          {who} published an update while you were working. Atlas brings in everything else on its own.{' '}
          {questions.length === 1 ? 'One part needs' : `${questions.length} parts need`} you to choose.
        </p>
        <small>{at + 1} of {questions.length} · <b>{fileTitle(file.path)}</b>{part?.under && <> · under “{part.under}”</>}</small>
      </section>

      <fieldset className="choose-options" disabled={finishing}>
        <legend>Which version should your draft keep?</legend>
        {cards.map(card => (
          <label key={card.side} className={`choose-card choose-option${typed === undefined && side === card.side ? ' on' : ''}`}>
            <span className="choose-option-head">
              <input
                type="radio" name="version" checked={typed === undefined && side === card.side}
                onChange={() => { setSide(card.side); setTyped(undefined) }}
              />
              <b>{card.title}</b><small>{card.note}</small>
            </span>
            <span className="choose-text">{card.body}</span>
          </label>
        ))}
      </fieldset>

      {typed !== undefined && (
        <label className="choose-card on choose-edit">
          <b>Your text</b>
          <textarea value={typed} rows={6} autoFocus onChange={e => setTyped(e.target.value)} />
        </label>
      )}

      <div className="choose-actions">
        <Button variant="ghost" disabled={finishing} onClick={onClose}>Not now</Button>
        <span />
        {at > 0 && <Button disabled={finishing} onClick={() => go(at - 1)}>Back</Button>}
        {part && typed === undefined && <Button disabled={finishing} onClick={() => setTyped(textOf(part, side))}>Edit the text</Button>}
        <Button variant="primary" disabled={finishing} onClick={() => go(at + 1)}>
          {finishing ? 'Updating your draft…' : `Use ${picked}${last ? '' : ' and go on'}`}
        </Button>
      </div>
    </>,
  )
}

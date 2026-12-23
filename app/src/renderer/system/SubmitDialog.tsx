import { useEffect, useRef, useState } from 'react'
import type { SubmitCheck } from '../../shared/drafts/submitCheck'
import type { Reviewer } from '../../shared/company/review'
import type { System } from '../../shared/system/readSystem'
import Button from '../components/Button'
import CheckList from '../components/CheckList'
import Input from '../components/Input'
import Modal from '../components/Modal'
import Select from '../components/Select'
import { useDraftRead } from '../hooks/useDraftRead'
import { askedAbout, firstReviewers, nameOf, names, stillNeeded, summarize } from '../utils/submitDraft'
import type { PrStatus } from './useDraftStatus'
import './SubmitDialog.css'

interface SubmitDialogProps {
  folder: string
  draftName: string
  system?: System
  /** The review this draft already has, if it's open. */
  review?: PrStatus
  flush: () => Promise<void>
  onSubmit: (title: string, description: string, reviewers: string[]) => Promise<boolean>
  onOpenFile: (path: string) => void
  onClose: () => void
}

const SHOWN = 6
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** Send a draft to the people who have to approve it. */
export default function SubmitDialog({ folder, draftName, system, review, flush, onSubmit, onOpenFile, onClose }: SubmitDialogProps) {
  // Decided when the form opens, because sending a first submission creates the review.
  const [adding] = useState(!!review && !review.draft)
  const [title, setTitle] = useState(review?.title || draftName)
  const [description, setDescription] = useState(review?.body ?? '')
  const [typed, setTyped] = useState(false)
  const [check, setCheck] = useState<SubmitCheck | null>(null)
  const [problem, setProblem] = useState('')
  const [onGitHub, setOnGitHub] = useState<Reviewer[] | null>(null)
  const [chosen, setChosen] = useState<string[]>([])
  const [allFiles, setAllFiles] = useState(false)
  const [state, setState] = useState<'writing' | 'sending' | 'sent'>('writing')

  // Look once, when the form opens. What's typed in it after that is the person's own.
  const first = useRef({ folder, system, review, flush })
  useEffect(() => {
    let closed = false
    const { folder, system, review, flush } = first.current
    void (async () => {
      await flush()
      const [looked, people] = await Promise.all([window.api.system.submitCheck(folder), window.api.github.collaborators(folder)])
      if (closed) return
      if (people.ok) setOnGitHub(people.collaborators)
      if (!looked.ok || !looked.check) { setProblem(looked.error ?? 'Atlas couldn’t look over this draft. Close this and try again.'); return }
      setCheck(looked.check)
      setChosen(firstReviewers(looked.check.plan, [...review?.reviewers ?? [], ...review?.changesRequestedBy ?? []]))
      if (!review?.body) setDescription(d => d || summarize(looked.check!.files, system))
    })()
    return () => { closed = true }
  }, [])

  // A key never leaves this computer, not even to be read by Claude.
  const read = useDraftRead(folder, title, !!check?.files.length && !check.found.some(t => t.level === 'key'))
  const written = read && !read.working && !read.error ? read.summary.trim() : ''
  const byClaude = !typed && !review?.body && !!written
  const whatChanged = byClaude ? written : description

  const plan = check?.plan ?? null
  const people: Reviewer[] = plan?.others ?? onGitHub ?? []
  const everyone = [...people, ...(plan?.approvals ?? []).flatMap(a => [a.ask, ...a.orElse]).filter(r => r !== null)]
  const person = (login: string): Reviewer => everyone.find(p => same(p.login, login)) ?? { login, name: login }
  const needed = (login: string) => !plan?.canSkip && stillNeeded(plan, chosen.filter(c => !same(c, login))).length > stillNeeded(plan, chosen).length
  const noAccess = onGitHub ? chosen.filter(login => !onGitHub.some(p => same(p.login, login))) : []
  const missing = stillNeeded(plan, chosen)
  const own = plan?.canSkip ? (plan.approvals.filter(a => !a.ask).map(a => a.about)) : []

  const keys = check?.found.filter(t => t.level === 'key') ?? []
  const unready = check?.checks.filter(c => c.blocks && c.problems.length) ?? []
  const ready = !!check && check.files.length + (adding ? 1 : 0) > 0 && !keys.length && !unready.length && !!title.trim() && state === 'writing'

  const submit = async () => {
    if (!ready) return
    setState('sending')
    const sent = await onSubmit(title.trim(), whatChanged.trim(), chosen.filter(login => !noAccess.includes(login)))
    setState(sent ? 'sent' : 'writing')
  }

  if (state === 'sent') {
    const asked = chosen.filter(login => !noAccess.includes(login)).map(person)
    return (
      <Modal isOpen onClose={onClose} title={adding ? 'Added to review' : 'Submitted for review'} maxWidth={440} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
        <p>
          {asked.length ? `${names(asked)} will see it in Atlas. ` : ''}
          You can keep editing. Choose “Add to review” when you want to send more.
        </p>
      </Modal>
    )
  }

  const files = check?.files ?? []
  return (
    <Modal
      isOpen
      onClose={state === 'sending' ? () => {} : onClose}
      title={adding ? 'Add to review' : 'Submit for review'}
      subtitle={adding ? 'Sends what you changed since last time.' : 'Nothing goes live until it’s approved and published.'}
      maxWidth={600}
      footer={
        <>
          <Button variant="ghost" disabled={state === 'sending'} onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!ready} onClick={submit}>{state === 'sending' ? 'Sending…' : adding ? 'Add to review' : 'Submit for review'}</Button>
        </>
      }
    >
      <div className="submit">
        {problem && <div className="submit-stop" role="alert">{problem}</div>}
        {keys.length > 0 && (
          <div className="submit-stop" role="alert">
            <b>Take {keys.length === 1 ? 'this' : 'these'} out before you send it</b>
            <ul>
              {keys.map((t, i) => <li key={i}><button onClick={() => onOpenFile(t.file)}>{nameOf(t.file, system)}</button>, line {t.line}: {t.what} (<code>{t.starts}</code>)</li>)}
            </ul>
            If it’s a real key, replace it with a new one too, because someone may have seen it.
          </div>
        )}
        {unready.map(c => (
          <div key={c.about} className="submit-stop" role="alert">
            <b>Finish {c.problems.length === 1 ? 'this' : 'these'} before you send it</b>
            <ul>{c.problems.map(p => <li key={p.file}><button onClick={() => onOpenFile(p.file)}>{nameOf(p.file, system)}</button>: {p.message}</li>)}</ul>
            Every new agent and job names who answers for it and the approved project it’s for.
          </div>
        ))}
        <label className="submit-field"><span>Title</span><Input value={title} maxLength={120} onChange={e => setTitle(e.target.value)} /></label>
        <label className="submit-field">
          <span>What changed</span>
          <textarea className="input" rows={5} value={whatChanged} onChange={e => { setTyped(true); setDescription(e.target.value) }} />
          <small>{byClaude ? 'Written by Claude from your changes. Edit freely.' : 'Started from your changes. Say why you made them, so it’s quick to approve.'}</small>
        </label>

        <div className="submit-panels">
          <section aria-label="Reviewers">
            <h3>Reviewers</h3>
            {!check && !problem && <p>Looking over your draft…</p>}
            {chosen.map(login => {
              const about = askedAbout(login, plan)
              return (
                <div key={login} className="submit-person">
                  <span className="submit-initial" aria-hidden>{person(login).name.charAt(0).toUpperCase()}</span>
                  <span><b>{person(login).name}</b>{about.length > 0 && <small>For {about.join(', ')}</small>}</span>
                  {!needed(login) && <button aria-label={`Don’t ask ${person(login).name}`} title="Don’t ask" onClick={() => setChosen(c => c.filter(l => l !== login))}>×</button>}
                </div>
              )
            })}
            {own.length > 0 && <p>You can approve {own.join(' and ')} yourself.</p>}
            {missing.length > 0 && <p>Nobody chosen can approve {missing.map(a => a.about).join(' or ')}. {plan?.canSkip ? 'As an admin, you can publish it anyway.' : ''}</p>}
            {plan?.approvals.filter(a => a.gate && a.why).map(a => <p key={a.about}><b>{a.about}:</b> {a.why}</p>)}
            {noAccess.length > 0 && <p className="submit-warn">{names(noAccess.map(person))} can’t open this system on GitHub yet, so {noAccess.length === 1 ? 'they' : 'they all'} won’t be asked. An admin can add them.</p>}
            {people.some(p => !chosen.some(c => same(c, p.login))) && (
              <Select
                label="Ask someone else"
                value=""
                placeholder="Ask someone else"
                options={people.map(p => p.login).filter(login => !chosen.some(c => same(c, login)))}
                labels={Object.fromEntries(people.map(p => [p.login, p.name]))}
                onChange={login => { if (login) setChosen(c => [...c, login]) }}
              />
            )}
          </section>
          <section aria-label="Checks">
            <h3>Checks</h3>
            {check && <CheckList brief checks={check.checks} found={check.found} system={system} read={read} onOpenFile={onOpenFile} />}
          </section>
        </div>

        {check && (
          <div className="submit-files">
            {files.length === 0 && 'This draft doesn’t change anything yet.'}
            {(allFiles ? files : files.slice(0, SHOWN)).map(f => f.change === 'removed'
              ? <span key={f.path} title={f.path}>{nameOf(f.path, system)} · removed</span>
              : <button key={f.path} title={f.path} onClick={() => onOpenFile(f.path)}>{nameOf(f.path, system)}{f.change === 'added' && ' · new'}</button>)}
            {!allFiles && files.length > SHOWN && <button onClick={() => setAllFiles(true)}>{files.length - SHOWN} more</button>}
          </div>
        )}
      </div>
    </Modal>
  )
}

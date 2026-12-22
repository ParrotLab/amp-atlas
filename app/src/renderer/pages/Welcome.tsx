import { useState, type ReactNode } from 'react'
import type { CompanyStatus, CopyProgress, Membership, SyncProgress } from '../../shared/company/membership'
import mark from '../assets/logos/amp-mark-color.png'
import Button from '../components/Button'
import { ShieldIcon } from '../components/SystemIcons'
import { AUTH_CHANGED_EVENT } from '../hooks/useAuth'
import { useSignIn } from '../hooks/useSignIn'
import Pill from '../ui/Pill'
import { setNewLook } from '../utils/newLook'
import { PersonShape } from '../ui/Shapes'
import ConnectClaude from './ConnectClaude'
import './Welcome.css'

interface FrameProps {
  step: 1 | 2 | 3
  /** What the finished steps found, shown under their names. */
  person?: string
  company?: string
  title: string
  intro: ReactNode
  children: ReactNode
}

/** The setup screens: what Atlas is and the three steps on the left, the current step on the right. */
function Frame({ step, person, company, title, intro, children }: FrameProps) {
  const steps = [
    { name: 'Sign in with GitHub', note: person ? `Signed in as ${person}` : 'So Atlas knows who you are.' },
    { name: 'Join your company', note: company ?? 'Atlas finds your company and your role.' },
    { name: 'Get your systems', note: 'Atlas downloads them and keeps them up to date.' },
  ]
  return (
    <div className="welcome">
      <aside className="welcome-side">
        <div className="welcome-logo"><img src={mark} alt="" />AMP Atlas</div>
        <div>
          <p className="welcome-promise">See the company you’ve built. Run it from one place.</p>
          <p className="welcome-note">Atlas sets everything up for you. You never need to download files or learn GitHub.</p>
        </div>
        <ol className="welcome-steps">
          {steps.map(({ name, note }, i) => {
            const state = i + 1 < step ? 'done' : i + 1 === step ? 'current' : 'later'
            return (
              <li key={name} className={state} aria-current={state === 'current' ? 'step' : undefined}>
                <span className="welcome-step-mark" aria-hidden="true">{state === 'done' ? '✓' : i + 1}</span>
                <span><b>{name}</b><small>{note}</small></span>
              </li>
            )
          })}
        </ol>
      </aside>
      <main className="welcome-main">
        <header>
          <span className="welcome-count">STEP {step} OF 3</span>
          <h1>{title}</h1>
          <p>{intro}</p>
        </header>
        {children}
      </main>
    </div>
  )
}

export function SignIn({ onConnected }: { onConnected: () => void }) {
  const { device, status, error, start } = useSignIn(onConnected)
  return (
    <Frame step={1} title="Sign in with GitHub" intro="Your company keeps its systems on GitHub. You sign in once, and Atlas does the rest.">
      <section className="welcome-card">
        {device ? (
          <>
            <b>Enter this code on GitHub</b>
            <p>We copied it for you and opened GitHub in your browser.</p>
            <div className="welcome-code">{device.userCode}</div>
            <div className="welcome-row">
              <span role="status">Waiting for you to approve…</span>
              <Button variant="outline" onClick={() => window.open(device.verificationUri)}>Open GitHub again</Button>
            </div>
          </>
        ) : (
          <>
            <b>Use the account your company invited</b>
            <p>If you have a personal and a work GitHub account, pick the work one.</p>
            {error && <p className="welcome-error" role="alert">{error}</p>}
            <div><Button variant="primary" disabled={status === 'waiting'} onClick={start}>{status === 'waiting' ? 'Opening GitHub…' : status === 'error' ? 'Try again' : 'Sign in with GitHub'}</Button></div>
          </>
        )}
      </section>
    </Frame>
  )
}

const ROLE_NAMES = { user: 'User', manager: 'Manager', admin: 'Admin' }
const ROLE_NOTES = {
  user: 'You can read, run playbooks, and suggest changes. A manager publishes them.',
  manager: 'You can publish your own changes and approve other people’s.',
  admin: 'You can publish, approve, and change your company’s settings.',
}

/** “Hannah for Delivery, Kristin for AI Ops”, or just the name when it's the same person everywhere. */
function approvers({ systems }: Membership): string {
  const names = [...new Set(systems.map(s => s.manager))]
  return names.length === 1 ? names[0] : names.map(n => `${n} for ${systems.filter(s => s.manager === n).map(s => s.name).join(' and ')}`).join(', ')
}

function JoinCompany({ memberships, onJoin, onWrong }: { memberships: Membership[]; onJoin: (m: Membership) => void; onWrong: () => void }) {
  const several = memberships.length > 1
  const { person, company } = memberships[0]
  return (
    <Frame
      step={2}
      person={person.name}
      title={several ? 'Choose your company' : 'We found your company'}
      intro={several ? 'You’re on more than one team list. Pick the one to open in Atlas.' : `You’re on the ${company} team list, so there’s nothing to type in.`}
    >
      {memberships.map(m => (
        <section key={m.repo} className="welcome-card" aria-label={m.company}>
          <div className="welcome-company">
            <span className="welcome-company-mark" aria-hidden="true">{m.company[0]}</span>
            <span><b>{m.company}</b><small>Company settings come from the private {m.repo} repo</small></span>
            <Pill tone="good">Verified by GitHub</Pill>
          </div>
          <dl className="welcome-facts">
            <div><dt>You</dt><dd><PersonShape name={m.person.name} size={24} /><b>{m.person.name}</b></dd></div>
            <div><dt>Your role</dt><dd><Pill tone="brand">{ROLE_NAMES[m.person.role]}</Pill>{ROLE_NOTES[m.person.role]}</dd></div>
            <div><dt>Your systems</dt><dd>{m.systems.map(s => s.name).join(', ') || 'None yet. Your admin can add some.'}</dd></div>
            {m.person.role === 'user' && m.systems.length > 0 && <div><dt>Who approves your drafts</dt><dd>{approvers(m)}</dd></div>}
          </dl>
          {several && <div><Button variant="primary" onClick={() => onJoin(m)}>Join {m.company}</Button></div>}
        </section>
      ))}
      <div className="welcome-row">
        <button className="welcome-link" onClick={onWrong}>Not your company?</button>
        {!several && <Button variant="primary" onClick={() => onJoin(memberships[0])}>Join {company}</Button>}
      </div>
    </Frame>
  )
}

function CopyRow({ name, note, copy }: { name: string; note: string; copy: CopyProgress }) {
  const { state, percent, message } = copy
  return (
    <li>
      <span>
        <b>{name}</b>
        <small className={state === 'failed' ? 'welcome-error' : undefined}>{message ?? (state === 'downloading' ? 'Downloading' : note)}</small>
        {state === 'downloading' && <progress aria-label={`Downloading ${name}`} max={100} value={percent} />}
      </span>
      {state === 'ready' && <Pill tone="good">Ready</Pill>}
      {state === 'waiting' && <Pill>Waiting</Pill>}
      {state === 'failed' && <Pill tone="bad">Not ready</Pill>}
      {state === 'downloading' && <small>{percent}%</small>}
    </li>
  )
}

const STARTING: CopyProgress = { state: 'waiting', percent: 0 }

interface GetSystemsProps { membership: Membership; progress: SyncProgress | null; onRetry: () => void; onOpen: () => void }

export function GetSystems({ membership, progress, onRetry, onOpen }: GetSystemsProps) {
  const settings = progress?.settings ?? STARTING
  const systems = progress?.systems.length ? progress.systems : membership.systems.map(s => ({ ...s, ...STARTING }))
  const copies = [settings, ...systems]
  const busy = copies.some(c => c.state === 'waiting' || c.state === 'downloading') && settings.state !== 'failed'
  const failed = !busy && copies.some(c => c.state === 'failed')
  return (
    <Frame
      step={3}
      person={membership.person.name}
      company={`${membership.company} · ${ROLE_NAMES[membership.person.role]}`}
      title={busy ? 'Getting your systems ready' : failed ? 'Some systems aren’t ready' : 'Your systems are ready'}
      intro={busy ? 'You can keep going while this finishes. Atlas keeps them up to date from now on.' : failed ? 'You can open Atlas now. It keeps trying on its own.' : 'Atlas keeps them up to date from now on.'}
    >
      <ul className="welcome-card welcome-copies">
        <CopyRow name={`${membership.company} company settings`} note="People, roles and rules" copy={settings} />
        {systems.map(s => <CopyRow key={s.id} name={s.name} note={s.subSystems === 1 ? '1 sub-system' : `${s.subSystems} sub-systems`} copy={s} />)}
      </ul>
      <ConnectClaude company={membership.company} />
      <section className="welcome-card welcome-company">
        <span><b>Where files are kept</b><small>Atlas’s own folder on this computer. You don’t need to open it.</small></span>
        <button className="welcome-link" onClick={() => void window.api.company.showFolder()}>Show folder</button>
      </section>
      <div className="welcome-row end">
        {failed && <Button variant="outline" onClick={onRetry}>Try again</Button>}
        <Button variant="primary" disabled={settings.state !== 'ready'} onClick={onOpen}>Open Atlas</Button>
      </div>
    </Frame>
  )
}

async function switchAccount(): Promise<void> {
  await window.api.auth.signOut()
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT))
}

/** Goes away with the new look's switch. Until then, nobody should get stuck behind it. */
const OldLook = () => <div><button className="welcome-link" onClick={() => setNewLook(false)}>Go back to the old look</button></div>

function NoCompany({ login, onCheck }: { login: string; onCheck: () => Promise<void> }) {
  const [copied, setCopied] = useState(false)
  const [checking, setChecking] = useState(false)
  const message = `Hi! Please add me to Atlas. My GitHub username is ${login}.`
  const copy = async () => { await navigator.clipboard.writeText(message); setCopied(true) }
  const check = async () => { setChecking(true); await onCheck(); setChecking(false) }
  return (
    <Frame step={2} person={login} title="You’re signed in, but not on a team yet" intro="Someone at your company needs to add you before Atlas can show you anything.">
      <section className="welcome-card">
        <div className="welcome-company">
          <span className="welcome-company-mark quiet" aria-hidden="true"><ShieldIcon size={22} /></span>
          <span><b>Send this to your admin</b><small>They add your username to the company’s settings. It takes one step.</small></span>
        </div>
        <div className="welcome-message"><span>{message}</span><Button variant="outline" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy message'}</Button></div>
      </section>
      <section className="welcome-card">
        <b>Signed in with the wrong account?</b>
        <p>If you have a personal and a work GitHub account, use the one your company invited.</p>
        <div><Button variant="outline" onClick={() => void switchAccount()}>Use a different GitHub account</Button></div>
      </section>
      <div className="welcome-row">
        <small>Atlas checks again every minute and lets you in as soon as you’re added.</small>
        <Button variant="primary" disabled={checking} onClick={() => void check()}>{checking ? 'Checking…' : 'Check again'}</Button>
      </div>
      <OldLook />
    </Frame>
  )
}

function Problem({ title, intro, details = [], onCheck }: { title: string; intro: string; details?: string[]; onCheck: () => Promise<void> }) {
  return (
    <Frame step={2} title={title} intro={intro}>
      {details.length > 0 && <section className="welcome-card"><b>What needs fixing</b><ul className="welcome-problems">{details.map(d => <li key={d}>{d}</li>)}</ul></section>}
      <div className="welcome-row">
        <small>Atlas checks again every minute.</small>
        <Button variant="primary" onClick={() => void onCheck()}>Check again</Button>
      </div>
      <OldLook />
    </Frame>
  )
}

/** Step 2, for whatever Atlas found out about the person's company. */
export function FindCompany({ status, onJoin, onCheck }: { status: Exclude<CompanyStatus, { state: 'joined' }>; onJoin: (m: Membership) => void; onCheck: () => Promise<void> }) {
  const [wrong, setWrong] = useState(false)
  if (status.state === 'found') {
    return wrong
      ? <NoCompany login={status.memberships[0].person.login} onCheck={async () => { await onCheck(); setWrong(false) }} />
      : <JoinCompany memberships={status.memberships} onJoin={onJoin} onWrong={() => setWrong(true)} />
  }
  if (status.state === 'none') return <NoCompany login={status.login} onCheck={onCheck} />
  if (status.state === 'broken') {
    return <Problem title="Your company’s settings need a fix" intro="Atlas can’t read them right now. Send this to your admin." details={status.problems} onCheck={onCheck} />
  }
  return <Problem title="Atlas can’t connect" intro="Check your internet connection. Nothing is lost." onCheck={onCheck} />
}

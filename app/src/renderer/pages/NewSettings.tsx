import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useParams } from 'react-router-dom'
import Button from '../components/Button'
import Select from '../components/Select'
import { useCompanyNow, type CompanyNow } from '../hooks/useCompany'
import { useProfile } from '../hooks/useProfile'
import { useSupport } from '../hooks/useSupport'
import { FileListChoices } from '../system/ArrangeFiles'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { PersonShape } from '../ui/Shapes'
import { GET_CLAUDE_URL } from '../utils/claude'
import { setEditorSetting, useEditorSetting, type TextSize } from '../utils/editorSetting'
import { setNewLook } from '../utils/newLook'
import { signOut } from '../utils/signOut'
import SystemsList from './SystemsList'
import './NewSettings.css'

const ROLE = { admin: 'Admin', manager: 'Manager', user: 'User' }

function Line({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="set-line">
      <span><b>{title}</b>{note && <small>{note}</small>}</span>
      {children}
    </div>
  )
}

/** How the copies on this computer are doing, in one sentence. */
export function aboutCopies({ membership, progress, updating, updatedAt }: Omit<CompanyNow, 'sync'>): string {
  if (updating) return 'Updating…'
  if (progress?.settings.state === 'failed') return progress.settings.message ?? 'The last update didn’t finish.'
  const failed = progress?.systems.filter(s => s.state === 'failed') ?? []
  if (failed.length) return `${failed.map(s => s.name).join(', ')} didn’t update. ${failed[0].message ?? ''}`.trim()
  const count = membership.systems.length
  const systems = count === 1 ? '1 system' : `${count} systems`
  return updatedAt ? `${systems}, up to date at ${updatedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : systems
}

function Account() {
  const profile = useProfile()
  const company = useCompanyNow()
  const support = useSupport()
  const [version, setVersion] = useState('')
  const [claude, setClaude] = useState<{ desktop: boolean; terminal: boolean } | null>(null)
  useEffect(() => {
    void window.api.app.version().then(setVersion)
    void window.api.claude.installed().then(setClaude)
  }, [])
  const person = company?.membership.person
  const name = person?.name ?? profile.name

  return (
    <>
      <section className="set-card set-person">
        <PersonShape name={name} size={44} />
        <span><b>{name}</b><small>{company?.membership.company}</small></span>
        {person && <Pill tone="brand">{ROLE[person.role]}</Pill>}
      </section>

      <section className="set-card">
        <h3>Accounts</h3>
        <Line title="GitHub" note={`Used for drafts and approvals.${profile.login ? ` Signed in as @${profile.login}.` : ''}`}>
          <Button variant="outline" size="sm" onClick={() => void signOut()}>Sign out</Button>
        </Line>
        {claude && (
          <Line
            title="Claude"
            note={claude.desktop || claude.terminal ? 'Used by “Work with Claude”. You sign in to it in Claude itself.' : 'Get the Claude app to use “Work with Claude”.'}
          >
            {claude.desktop || claude.terminal
              ? <Pill tone="good">On this computer</Pill>
              : <Button variant="outline" size="sm" onClick={() => window.open(GET_CLAUDE_URL)}>Get Claude</Button>}
          </Line>
        )}
      </section>

      <section className="set-card">
        <h3>This computer</h3>
        {company && (
          <Line title="Copies of your systems" note={aboutCopies(company)}>
            <Button variant="outline" size="sm" disabled={company.updating} onClick={() => void company.sync()}>Update now</Button>
          </Line>
        )}
        <Line title="Atlas version" note={`${version}${version && '. '}Atlas looks for updates each time it opens.`} />
        <Line title="Something not working?" note="Copy what Atlas has logged, or send us a report.">
          <Button variant="outline" size="sm" onClick={() => void support.copyLogs()}>Copy logs</Button>
          <Button variant="outline" size="sm" onClick={support.revealLogs}>Show the file</Button>
          <Button variant="outline" size="sm" onClick={() => void support.report()}>Report a problem</Button>
        </Line>
        <Line title="New look" note="Your systems, tabs and drafts stay the same if you go back.">
          <Button variant="outline" size="sm" onClick={() => setNewLook(false)}>Use the old look</Button>
        </Line>
      </section>
    </>
  )
}

function Editor() {
  const { textSize, showProperties } = useEditorSetting()
  return (
    <>
      <section className="set-card">
        <h3>File list</h3>
        <FileListChoices />
      </section>
      <section className="set-card">
        <h3>Documents</h3>
        <label className="set-line">
          <span><b>Show properties under the title</b><small>Such as status, run mode and grade</small></span>
          <input type="checkbox" checked={showProperties} onChange={e => setEditorSetting({ showProperties: e.target.checked })} />
        </label>
        <Line title="Text size">
          <div className="set-select">
            <Select
              label="Text size" required value={textSize} options={['small', 'normal', 'large']}
              labels={{ small: 'Small', normal: 'Normal', large: 'Large' }}
              onChange={size => setEditorSetting({ textSize: size as TextSize })}
            />
          </div>
        </Line>
      </section>
    </>
  )
}

const SECTIONS = [
  { id: 'account', name: 'Account', about: 'Your sign-ins and this computer.', Page: Account },
  { id: 'systems', name: 'Systems', about: 'Your company’s systems are added for you. You can add your own too.', Page: SystemsList },
  { id: 'editor', name: 'Editor', about: 'How files look to you. This doesn’t change anyone else’s view.', Page: Editor },
]

export default function NewSettings() {
  const { section } = useParams()
  const now = SECTIONS.find(s => s.id === section) ?? SECTIONS[0]
  return (
    <div className="settings-page">
      <div className="set">
        <PageHeader title="Settings" />
        <div className="set-columns">
          <nav className="set-nav" aria-label="Settings">
            {SECTIONS.map(s => (
              <NavLink key={s.id} to={`/settings/${s.id}`} className={s === now ? 'here' : ''} aria-current={s === now ? 'page' : undefined}>{s.name}</NavLink>
            ))}
          </nav>
          <div className="set-body">
            <div><h2>{now.name}</h2><p>{now.about}</p></div>
            <now.Page />
          </div>
        </div>
      </div>
    </div>
  )
}

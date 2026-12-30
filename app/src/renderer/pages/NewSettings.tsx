import { useEffect, useState } from 'react'
import { Link, NavLink, useParams } from 'react-router-dom'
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
import { signOut } from '../utils/signOut'
import { AgentsPage, CompanyPage, PeoplePage } from './CompanySettings'
import GuardrailsPage from './Guardrails'
import SettingsLine from './SettingsLine'
import SystemsList from './SystemsList'
import './NewSettings.css'

const ROLE = { admin: 'Admin', manager: 'Manager', user: 'User' }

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
        <SettingsLine title="GitHub" note={`Used for drafts and approvals.${profile.login ? ` Signed in as @${profile.login}.` : ''}`}>
          <Button variant="outline" size="sm" onClick={() => void signOut()}>Sign out</Button>
        </SettingsLine>
        {claude && (
          <SettingsLine
            title="Claude"
            note={claude.desktop || claude.terminal ? 'Where you paste what “Copy for Claude” gives you. You sign in to it in Claude itself.' : 'Get the Claude app, so you have somewhere to paste what “Copy for Claude” gives you.'}
          >
            {claude.desktop || claude.terminal
              ? <Pill tone="good">On this computer</Pill>
              : <Button variant="outline" size="sm" onClick={() => window.open(GET_CLAUDE_URL)}>Get Claude</Button>}
          </SettingsLine>
        )}
      </section>

      <section className="set-card">
        <h3>This computer</h3>
        {company && (
          <SettingsLine title="Copies of your systems" note={aboutCopies(company)}>
            <Button variant="outline" size="sm" disabled={company.updating} onClick={() => void company.sync()}>Update now</Button>
          </SettingsLine>
        )}
        <SettingsLine title="Atlas version" note={`${version}${version && '. '}Atlas looks for updates each time it opens.`} />
        <SettingsLine title="Something not working?" note="Copy what Atlas has logged, or send us a report.">
          <Button variant="outline" size="sm" onClick={() => void support.copyLogs()}>Copy logs</Button>
          <Button variant="outline" size="sm" onClick={support.revealLogs}>Show the file</Button>
          <Button variant="outline" size="sm" onClick={() => void support.report()}>Report a problem</Button>
        </SettingsLine>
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
        <SettingsLine title="Text size">
          <div className="set-select">
            <Select
              label="Text size" required value={textSize} options={['small', 'normal', 'large']}
              labels={{ small: 'Small', normal: 'Normal', large: 'Large' }}
              onChange={size => setEditorSetting({ textSize: size as TextSize })}
            />
          </div>
        </SettingsLine>
      </section>
    </>
  )
}

const SECTIONS = [
  { id: 'account', name: 'Account', about: 'Your sign-ins and this computer.', Page: Account },
  { id: 'systems', name: 'Systems', about: 'Your company’s systems are added for you. You can add your own too.', Page: SystemsList },
  { id: 'editor', name: 'Editor', about: 'How files look to you. This doesn’t change anyone else’s view.', Page: Editor },
]
const ADMIN_SECTIONS = [
  { id: 'company', name: 'Company', about: 'What everyone shares. Only admins see this.', Page: CompanyPage },
  { id: 'people', name: 'People & roles', about: 'Three roles for the whole company. Only admins see this.', Page: PeoplePage },
  { id: 'agents', name: 'Agents & automations', about: 'Where AI work runs and what it can reach. Only admins see this.', Page: AgentsPage },
  { id: 'guardrails', name: 'Guardrails', about: 'Hard limits the server enforces, whatever a playbook says. Only admins see this.', Page: GuardrailsPage },
]

export default function NewSettings() {
  const { section } = useParams()
  const admin = useCompanyNow()?.membership.person.role === 'admin'
  const now = [...SECTIONS, ...admin ? ADMIN_SECTIONS : []].find(s => s.id === section) ?? SECTIONS[0]
  const link = (s: typeof SECTIONS[number]) => (
    <NavLink key={s.id} to={`/settings/${s.id}`} className={s === now ? 'here' : ''} aria-current={s === now ? 'page' : undefined}>{s.name}</NavLink>
  )
  return (
    <div className="settings-page">
      <div className="set">
        <PageHeader title="Settings" />
        <div className="set-columns">
          <nav className="set-nav" aria-label="Settings">
            {SECTIONS.map(link)}
            {admin && <><span className="set-group">ADMINS</span>{ADMIN_SECTIONS.map(link)}<Link to="/people">People & agents</Link></>}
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

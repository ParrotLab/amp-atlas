import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Person, Role } from '../../shared/company/schema'
import { COMPANY_FILES, type CompanySettings } from '../../shared/company/settingsEditor'
import Button from '../components/Button'
import ConfirmModal from '../components/ConfirmModal'
import Input from '../components/Input'
import Modal from '../components/Modal'
import Select from '../components/Select'
import { useToast } from '../components/Toast'
import { useCompanyNow } from '../hooks/useCompany'
import { useEverySystem } from '../hooks/useEverySystem'
import DataTable from '../ui/DataTable'
import Pill from '../ui/Pill'
import { PersonShape, SystemShape } from '../ui/Shapes'
import { connectedTools } from '../utils/tools'
import { count, when } from '../utils/when'
import SettingsLine from './SettingsLine'
import './AddCompanySystem.css'
import './CompanySettings.css'

const FAILED = 'Something went wrong. Try again.'
const ROLE = { user: 'User', manager: 'Manager', admin: 'Admin' }
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** The settings as they are on GitHub, read again after each change. */
export function useCompanySettings() {
  const [settings, setSettings] = useState<CompanySettings | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    const r = await window.api.company.settings()
    if (r.settings) { setSettings(r.settings); setError('') } else setError(r.error ?? FAILED)
  }, [])
  useEffect(() => { void load() }, [load])
  return { settings, error, load }
}

export function Waiting({ error, load }: { error: string; load: () => Promise<void> }) {
  return (
    <section className="set-card">
      {error ? <SettingsLine title="Atlas couldn’t open these settings" note={error}><Button variant="outline" size="sm" onClick={() => void load()}>Try again</Button></SettingsLine> : <p role="status">Loading…</p>}
    </section>
  )
}

/** What the whole company shares, and where it's kept. */
export function CompanyPage() {
  const { settings, error, load } = useCompanySettings()
  const now = useCompanyNow()
  if (!settings) return <Waiting error={error} load={load} />
  const { repo, server, written, lastChange } = settings
  const open = (path: string) => window.open(`https://github.com/${repo}${path}`)
  return (
    <>
      <section className="set-card">
        <h3>What every person and agent gets</h3>
        {COMPANY_FILES.map(f => (
          <SettingsLine key={f.path} title={f.name} note={f.about}>
            {written.includes(f.path)
              ? <Button variant="outline" size="sm" aria-label={`Open ${f.name}`} onClick={() => open(`/blob/HEAD/${f.path}`)}>Open on GitHub</Button>
              : <Pill>{f.missing}</Pill>}
          </SettingsLine>
        ))}
      </section>
      <section className="set-card">
        <h3>Where it’s kept</h3>
        <SettingsLine title="Company settings" note={repo}>
          <Button variant="outline" size="sm" aria-label="Open the company settings" onClick={() => open('')}>Open on GitHub</Button>
        </SettingsLine>
        <SettingsLine title="Atlas server" note={server ?? 'Runs jobs, the inbox and the action log'}>
          {!server && <Pill>Not set up yet</Pill>}
        </SettingsLine>
        <SettingsLine title="Last change" note={lastChange ? `${lastChange.who}, ${when(lastChange.when)}: ${lastChange.what}` : 'None yet'}>
          <Button variant="outline" size="sm" onClick={() => open('/commits')}>History</Button>
        </SettingsLine>
      </section>
      {now && <p className="set-foot">People at {now.membership.company} get changes the next time their Atlas updates.</p>}
    </>
  )
}

const CAN: [string, string, string, string][] = [
  ['Read their systems, run playbooks, make drafts', 'Yes', 'Yes', 'Yes'],
  ['Publish their own drafts', 'After approval', 'After approval', 'Yes'],
  ['Approve other people’s drafts and agent actions', 'No', 'Yes', 'Yes'],
  ['See metrics, runs and the action log', 'No', 'Yes', 'Yes'],
  ['See the scorecard, cost, tokens and models', 'No', 'No', 'Yes'],
  ['Start, pause or change a job', 'No', 'As a draft', 'Yes'],
  ['Delete, disconnect, change roles or limits', 'No', 'No', 'Yes'],
]

interface PersonDialogProps {
  settings: CompanySettings
  /** Null to add someone. */
  person: Person | null
  isMe: boolean
  onClose: () => void
  onSaved: (message: string) => void
}

function PersonDialog({ settings, person, isMe, onClose, onSaved }: PersonDialogProps) {
  const [github, setGithub] = useState(person?.github ?? '')
  const [name, setName] = useState(person?.name ?? '')
  const [role, setRole] = useState<Role>(person?.role ?? 'user')
  const [all, setAll] = useState(person?.systems === 'all')
  const [picked, setPicked] = useState<string[]>(person && person.systems !== 'all' ? person.systems : [])
  const [removing, setRemoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async (work: () => Promise<{ ok: boolean; error?: string }>, message: string) => {
    setBusy(true)
    setError('')
    const r = await work()
    setBusy(false)
    if (r.ok) onSaved(message)
    else setError(r.error ?? FAILED)
  }
  const save = () => {
    const wanted: Person = { github: github.trim().replace(/^@/, ''), name: name.trim(), role, systems: all ? 'all' : settings.systems.map(s => s.id).filter(id => picked.includes(id)) }
    void run(() => person ? window.api.company.changePerson(wanted) : window.api.company.addPerson(wanted), person ? `${wanted.name}’s settings are saved.` : `${wanted.name} is in Atlas.`)
  }
  const remove = () => {
    setRemoving(false)
    void run(() => window.api.company.removePerson(github), `${name} is out of Atlas. Take away their access on GitHub too.`)
  }
  const nothing = !all && !picked.length

  if (removing) return (
    <ConfirmModal
      isOpen danger title={`Take ${name} out of Atlas?`} confirmLabel="Take out"
      message="They lose the company’s systems in Atlas. Their access on GitHub stays until you take it away there."
      onConfirm={remove} onCancel={() => setRemoving(false)}
    />
  )
  return (
    <Modal
      isOpen
      onClose={() => { if (!busy) onClose() }}
      maxWidth={500}
      title={person ? person.name : 'Add a person'}
      subtitle={person ? `@${person.github}` : 'They’ll see their systems the first time they sign in to Atlas.'}
      footer={
        <>
          {person && !isMe && <Button variant="ghost" className="person-remove" disabled={busy} onClick={() => setRemoving(true)}>Take out of Atlas</Button>}
          <Button variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !github.trim() || !name.trim() || nothing} onClick={save}>{busy ? 'Saving…' : person ? 'Save' : 'Add'}</Button>
        </>
      }
    >
      <div className="add-details">
        <label><span className="modal-field-label">Name</span><Input value={name} onChange={e => setName(e.target.value)} /></label>
        {!person && <label><span className="modal-field-label">GitHub username</span><Input value={github} spellCheck={false} onChange={e => setGithub(e.target.value)} /></label>}
        <div>
          <span className="modal-field-label">Role</span>
          <Select label="Role" required disabled={isMe} value={role} options={['user', 'manager', 'admin']} labels={ROLE} onChange={r => setRole(r as Role)} />
          {isMe && <p className="add-note">Only another admin can change your role.</p>}
        </div>
        <fieldset className="person-systems">
          <legend className="modal-field-label">Systems</legend>
          <label><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> All, including new ones</label>
          {!all && settings.systems.map(s => (
            <label key={s.id}><input type="checkbox" checked={picked.includes(s.id)} onChange={e => setPicked(e.target.checked ? [...picked, s.id] : picked.filter(id => id !== s.id))} /> {s.name}</label>
          ))}
        </fieldset>
        <p className="add-note">On GitHub, they also need {role === 'admin' ? 'Admin' : 'Read'} on {settings.repo.split('/')[1]} and Write on each of these systems. Atlas doesn’t change that for you. If GitHub sends them an invitation, they accept it before they open Atlas.</p>
      </div>
      {error && <p className="add-error" role="alert">{error}</p>}
    </Modal>
  )
}

/** Everyone in the company, with their role and systems. */
export function PeoplePage() {
  const { settings, error, load } = useCompanySettings()
  const company = useCompanyNow()
  const { showToast } = useToast()
  const [editing, setEditing] = useState<Person | 'new' | null>(null)
  if (!settings) return <Waiting error={error} load={load} />
  const me = company?.membership.person.login ?? ''
  const systemsOf = (p: Person) => p.systems === 'all' ? 'All' : p.systems.map(id => settings.systems.find(s => s.id === id)?.name ?? id).join(', ')
  const saved = (message: string) => {
    setEditing(null)
    showToast(message)
    void load()
    void company?.sync()
  }
  return (
    <>
      <DataTable
        label="People"
        rows={settings.people}
        rowKey={p => p.github}
        empty="Nobody yet."
        columns={[
          { key: 'person', header: 'Person', cell: p => <span className="person-cell"><PersonShape name={p.name} size={28} /><span><b>{p.name}</b><small>@{p.github}</small></span></span> },
          { key: 'role', header: 'Role', cell: p => <Pill tone={p.role === 'user' ? 'neutral' : 'brand'}>{ROLE[p.role]}</Pill> },
          { key: 'systems', header: 'Systems', cell: systemsOf },
          { key: 'change', header: '', align: 'right', cell: p => <Button variant="outline" size="sm" aria-label={`Change ${p.name}`} onClick={() => setEditing(p)}>Change</Button> },
        ]}
      />
      <div><Button variant="primary" onClick={() => setEditing('new')}>Add a person</Button></div>
      <h3 className="set-heading">What they can do</h3>
      <DataTable
        label="What they can do"
        rows={CAN}
        rowKey={r => r[0]}
        empty=""
        columns={[
          { key: 'what', header: '', cell: r => r[0] },
          { key: 'user', header: 'User', width: 120, cell: r => r[1] },
          { key: 'manager', header: 'Manager', width: 120, cell: r => r[2] },
          { key: 'admin', header: 'Admin', width: 90, cell: r => r[3] },
        ]}
      />
      {editing && <PersonDialog settings={settings} person={editing === 'new' ? null : editing} isMe={editing !== 'new' && same(editing.github, me)} onClose={() => setEditing(null)} onSaved={saved} />}
    </>
  )
}

/** The agents in every system, and the connected tools their instructions list. */
export function AgentsPage() {
  const whole = useEverySystem()
  if (!whole) return <section className="set-card"><p role="status">Loading…</p></section>
  const agents = whole.systems.flatMap(system => system.contents.agents.map(agent => ({ system, agent })))
  const open = agents.filter(a => !a.agent.tools.length)
  const tools = new Map<string, string[]>()
  for (const { agent } of agents) for (const tool of connectedTools(agent.tools)) tools.set(tool, [...tools.get(tool) ?? [], agent.name])
  const rows = [...tools].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
  return (
    <>
      <section className="set-card">
        <h3>Claude agents</h3>
        {whole.systems.map(s => (
          <SettingsLine key={s.id} title={s.name} note={s.contents.agents.map(a => a.name).join(', ') || 'No agents yet'}>
            <SystemShape color={s.color} icon={s.icon} size={14} label={s.name} />
            <span className="set-count">{count(s.contents.agents.length, 'agent')}</span>
          </SettingsLine>
        ))}
        <p className="set-more"><Link to="/people">See them in People & agents</Link></p>
      </section>
      <section className="set-card">
        <h3>Tools agents can use</h3>
        {open.length > 0 && <p className="set-warning">{open.map(a => a.agent.name).join(', ')} {open.length === 1 ? 'doesn’t list its tools, so it' : 'don’t list their tools, so they'} can use everything Claude is connected to.</p>}
        {rows.length === 0 && <p>No agent lists a connected tool.</p>}
        {rows.map(([tool, users]) => <SettingsLine key={tool} title={tool} note={users.join(', ')}><span className="set-count">{count(users.length, 'agent')}</span></SettingsLine>)}
      </section>
      <p className="set-foot">This comes from each agent’s own instructions. To change what one can use, edit its file in a draft.</p>
    </>
  )
}

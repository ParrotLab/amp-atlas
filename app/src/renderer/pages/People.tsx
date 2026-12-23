import { useState } from 'react'
import { Link, NavLink, useParams } from 'react-router-dom'
import type { CompanyPerson } from '../../shared/company/about'
import Select from '../components/Select'
import { useCompanyNow } from '../hooks/useCompany'
import { useEverySystem, type WholeCompany } from '../hooks/useEverySystem'
import { useProfile } from '../hooks/useProfile'
import { useWork } from '../hooks/useWork'
import SubSystemGrid from '../system/SubSystemGrid'
import { WorkRow } from '../system/WorkRow'
import Card, { Filters, Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { AgentShape, PersonShape, SystemShape } from '../ui/Shapes'
import { agentSubSystem } from '../utils/describeFile'
import { agentLink, personLink } from '../utils/links'
import { count } from '../utils/when'
import { runBy, subSystemName, subSystemsRunBy, type AllWork } from '../utils/workItems'
import './People.css'

const ROLE = { admin: 'Admin', manager: 'Manager', user: 'User' } as const
type Kind = 'everyone' | 'people' | 'agents'

/** What someone runs, such as “runs Kitchen and 2 sub-systems”. */
function runsWhat(whole: WholeCompany, person: CompanyPerson): string {
  const all = runBy(whole, person.login)
  const systems = all.filter(r => !r.subSystem).map(r => r.system.name)
  const subs = all.filter(r => r.subSystem).length
  return [systems.length > 2 ? count(systems.length, 'system') : systems.join(' and '), subs && count(subs, 'sub-system')].filter(Boolean).join(' and ')
}

function PersonDetail({ whole, person, work }: { whole: WholeCompany; person: CompanyPerson; work: AllWork | null }) {
  const runs = runBy(whole, person.login)
  const owned = subSystemsRunBy(whole, person.login)
  const playbooks = owned.reduce((n, o) => n + o.system.contents.playbooks.filter(p => p.subSystem === o.id).length, 0)
  const gates = whole.gates.filter(g => g.approvers.some(a => a.toLowerCase() === person.login.toLowerCase()))
  const waiting = work?.items.filter(i => i.waitingOn.includes(person.name)) ?? []
  const places = person.systems.flatMap(id => whole.systems.find(s => s.companyId === id) ?? [])

  return (
    <div className="page-column">
      <section className="card" aria-label={person.name}>
        <div className="person-top">
          <PersonShape name={person.name} size={60} />
          <div><h1>{person.name}</h1><p>{ROLE[person.role]} · @{person.login}{places.length > 0 && ` · works in ${places.map(p => p.name).join(', ')}`}</p></div>
        </div>
        <div className="tiles">
          <span className="tile"><b>{owned.length}</b>{owned.length === 1 ? 'sub-system' : 'sub-systems'} they run</span>
          <span className="tile"><b>{playbooks}</b>playbooks and SOPs in them</span>
          <span className="tile"><b>{work ? waiting.length : '–'}</b>waiting on them</span>
        </div>
      </section>
      {owned.length > 0 && (
        <Card title="Runs">
          <SubSystemGrid owned={owned} />
        </Card>
      )}
      <Card title="Decides">
        {gates.length === 0 && <p className="card-empty">{runs.length ? 'Approves drafts in what they run.' : 'Nothing needs their approval.'}</p>}
        {gates.map(g => <div className="row" key={g.name}><Pill tone="gate">{g.name}</Pill><span className="row-text"><small>{g.why ?? 'Needs their approval'}</small></span></div>)}
      </Card>
      <Card title={`Waiting on ${person.name.split(' ')[0]}`}>
        {!work ? <p className="card-empty">Loading…</p> : waiting.length === 0 && <p className="card-empty">Nothing right now.</p>}
        {waiting.map(i => <WorkRow key={i.key} item={i} />)}
      </Card>
    </div>
  )
}

/** Who runs what, who decides, and the agents that do some of the work. */
export default function People() {
  const { login = '' } = useParams()
  const whole = useEverySystem()
  const work = useWork(whole)
  const me = useProfile().login
  const company = useCompanyNow()?.membership.company
  const [kind, setKind] = useState<Kind>('everyone')
  const [systemId, setSystemId] = useState('')
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

  const system = whole?.systems.find(s => s.id === systemId)
  const people = whole?.people.filter(p => !system || (system.companyId && p.systems.includes(system.companyId))) ?? []
  const agents = (system ? [system] : whole?.systems ?? []).flatMap(s => s.contents.agents.map(agent => ({ system: s, agent })))
  const person = whole?.people.find(p => same(p.login, login || me)) ?? people[0]

  return (
    <Page>
      <PageHeader title="People & agents" subtitle={`Who runs what${company ? ` at ${company}` : ''}, who decides, and the agents doing some of the work.`} />
      {!whole ? <p className="card-empty" role="status">Loading…</p> : (
        <div className="people-columns">
          <section className="card flush people-list" aria-label="Everyone">
            <div className="people-tools">
              <Filters label="Show" value={kind} onChange={setKind} options={[{ value: 'everyone', label: 'Everyone' }, { value: 'people', label: 'People' }, { value: 'agents', label: 'Agents' }]} />
              <Select label="System" placeholder="All systems" value={systemId} options={whole.systems.map(s => s.id)} labels={Object.fromEntries(whole.systems.map(s => [s.id, s.name]))} onChange={setSystemId} />
            </div>
            {kind !== 'agents' && (
              <>
                <h2>People · {people.length}</h2>
                {people.length === 0 && <p className="card-empty">Nobody is set up here yet.</p>}
                {people.map(p => {
                  const runs = runsWhat(whole, p)
                  return (
                    <Link key={p.login} to={personLink(p.login)} className={`row${p === person ? ' active' : ''}`} aria-current={p === person ? 'page' : undefined}>
                      <PersonShape name={p.name} size={32} />
                      <span className="row-text"><b>{p.name}</b><small>{ROLE[p.role]}{runs && ` · runs ${runs}`}</small></span>
                    </Link>
                  )
                })}
              </>
            )}
            {kind !== 'people' && (
              <>
                <h2>Agents · {agents.length}</h2>
                {agents.length === 0 && <p className="card-empty">No agents here yet.</p>}
                {agents.map(({ system: s, agent }) => (
                  <NavLink key={`${s.id} ${agent.id}`} to={agentLink(s.id, agent.id)} className="row">
                    <AgentShape state="idle" size={28} />
                    <span className="row-text"><b>{agent.name}</b><small>{subSystemName(s, agentSubSystem(agent, s.contents)) ?? s.name} · {count(agent.playbooks.length, 'playbook')}</small></span>
                    <SystemShape color={s.color} icon={s.icon} size={14} label={s.name} />
                  </NavLink>
                ))}
              </>
            )}
          </section>
          {person ? <PersonDetail whole={whole} person={person} work={work} /> : <Card title="People"><p className="card-empty">Your company’s people show up here once its settings are on this computer.</p></Card>}
        </div>
      )}
    </Page>
  )
}

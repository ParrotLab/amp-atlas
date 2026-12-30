import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import type { InboxItem } from '../../shared/api/types'
import type { CompanyPerson } from '../../shared/company/about'
import Select from '../components/Select'
import { useCompanyNow } from '../hooks/useCompany'
import { useEverySystem, type WholeCompany } from '../hooks/useEverySystem'
import { useProfile } from '../hooks/useProfile'
import { useWork } from '../hooks/useWork'
import { KINDS } from '../inbox/kinds'
import { PeopleFrame } from '../operations/Frame'
import { isPerson } from '../planning/planItems'
import SubSystemGrid from '../system/SubSystemGrid'
import { ProjectRow, WorkRow } from '../system/WorkRow'
import Card from '../ui/Card'
import Pill from '../ui/Pill'
import { PersonShape } from '../ui/Shapes'
import { ago } from '../utils/clock'
import { personLink } from '../utils/links'
import { ROLE, runBy, runsWhat, subSystemName, subSystemsRunBy, type AllWork } from '../utils/workItems'
import './People.css'

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** What agents asked someone, in every system. Reviews are left out, since the drafts already say who they wait on, and so is anything that's only to read. */
function useAskedOf(whole: WholeCompany, login: string): InboxItem[] {
  const [found, setFound] = useState<{ login: string; items: InboxItem[] } | null>(null)
  useEffect(() => {
    let gone = false
    const ids = whole.systems.flatMap(s => s.companyId ?? [])
    void Promise.all(ids.map(id => window.api.server.ask('systemInbox', id).catch(() => null))).then(answers => {
      if (gone) return
      const items = answers.flatMap(a => a?.ok ? a.value.items : [])
      setFound({ login, items: items.filter(i => i.type !== 'review_draft' && i.type !== 'notice' && i.asked.some(p => same(p.login, login))) })
    })
    return () => { gone = true }
  }, [whole, login])
  return found?.login === login ? found.items : []
}

/** What someone has to answer. Only admins see it. */
function WaitingOn({ whole, person, work }: { whole: WholeCompany; person: CompanyPerson; work: AllWork | null }) {
  const asked = useAskedOf(whole, person.login)
  const reviews = work?.items.filter(i => i.waitingOn.includes(person.name)) ?? []
  return (
    <Card title={`Waiting on ${person.name.split(' ')[0]}`} action={<small>Only admins see this</small>}>
      {!work ? <p className="card-empty" role="status">Loading…</p> : !reviews.length && !asked.length && <p className="card-empty">Nothing right now.</p>}
      {reviews.map(i => <WorkRow key={i.key} item={i} />)}
      {asked.map(i => (
        <Link className="row" key={i.id} to={i.run ? `/operations/runs/${encodeURIComponent(i.run)}` : `/inbox/${encodeURIComponent(i.id)}`}>
          <span className="row-text"><b>{i.title}</b><small>{i.from.name && `Asked by ${i.from.name}, `}{ago(i.createdAt)}</small></span>
          <Pill tone="brand">{KINDS[i.type].label}</Pill>
        </Link>
      ))}
    </Card>
  )
}

function PersonDetail({ whole, person, work, admin }: { whole: WholeCompany; person: CompanyPerson; work: AllWork | null; admin: boolean }) {
  const runs = runBy(whole, person.login)
  const owned = subSystemsRunBy(whole, person.login)
  const gates = whole.gates.filter(g => g.approvers.some(a => same(a, person.login)))
  const places = person.systems.flatMap(id => whole.systems.find(s => s.companyId === id)?.name ?? [])
  const projects = work?.projects.filter(p => p.state !== 'done' && p.owner?.split(/,|&|\+|\band\b/).some(o => isPerson(whole, o.trim(), person.login)))
  return (
    <div className="page-column">
      <section className="card" aria-label={person.name}>
        <div className="person-top">
          <PersonShape name={person.name} size={60} />
          <div><h2>{person.name}</h2><p>{ROLE[person.role]} · @{person.login}{places.length > 0 && ` · works in ${places.join(', ')}`}</p></div>
        </div>
      </section>
      {admin && <WaitingOn whole={whole} person={person} work={work} />}
      {owned.length > 0 && <Card title="Looks after"><SubSystemGrid owned={owned} /></Card>}
      <Card title="Working on">
        {!projects ? <p className="card-empty" role="status">Loading…</p> : projects.length === 0 && <p className="card-empty">No projects right now.</p>}
        {projects?.map(p => <ProjectRow key={p.key} project={p} />)}
      </Card>
      <Card title="Approves">
        {runs.length + gates.length === 0 && <p className="card-empty">Nothing needs their approval.</p>}
        {runs.map(({ system, subSystem }) => (
          <div className="row" key={`${system.id} ${subSystem}`}>
            <span className="row-text"><b>Drafts that change {subSystemName(system, subSystem) ?? system.name}</b><small>Any playbook, guide or project in it</small></span>
          </div>
        ))}
        {gates.map(g => <div className="row" key={g.name}><span className="row-text"><b>{g.name}</b><small>{g.why ?? 'Always needs an approval'}</small></span></div>)}
      </Card>
    </div>
  )
}

/** Who runs what, and who to ask. */
export default function People() {
  const { login = '' } = useParams()
  const whole = useEverySystem()
  const work = useWork(whole)
  const me = useProfile().login
  const admin = useCompanyNow()?.membership.person.role === 'admin'
  const [systemId, setSystemId] = useState('')

  const system = whole?.systems.find(s => s.id === systemId)
  const people = whole?.people.filter(p => !system || (system.companyId && p.systems.includes(system.companyId))) ?? []
  const person = whole?.people.find(p => same(p.login, login || me)) ?? people[0]

  // The list of everyone is for admins. A person's own page opens from their name, for anyone.
  if (!admin) {
    if (!login) return <Navigate to="/" replace />
    return <PeopleFrame>{!whole ? <p className="card-empty" role="status">Loading…</p> : person && <PersonDetail whole={whole} person={person} work={work} admin={false} />}</PeopleFrame>
  }
  return (
    <PeopleFrame>
      {!whole ? <p className="card-empty" role="status">Loading…</p> : (
        <div className="people-columns">
          <section className="card flush people-list" aria-label="Everyone">
            {whole.systems.length > 1 && (
              <div className="people-tools">
                <Select label="System" placeholder="All systems" value={systemId} options={whole.systems.map(s => s.id)} labels={Object.fromEntries(whole.systems.map(s => [s.id, s.name]))} onChange={setSystemId} />
              </div>
            )}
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
          </section>
          {person ? <PersonDetail whole={whole} person={person} work={work} admin={admin} /> : <Card title="People"><p className="card-empty">Your company’s people show up here once its settings are on this computer.</p></Card>}
        </div>
      )}
    </PeopleFrame>
  )
}

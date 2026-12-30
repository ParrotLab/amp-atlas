import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { InboxItem, InboxType } from '../../shared/api/types'
import type { Agent } from '../../shared/system/readSystem'
import Button from '../components/Button'
import { useCompanyNow } from '../hooks/useCompany'
import { useEverySystem, type OpenSystem, type WholeCompany } from '../hooks/useEverySystem'
import { usePlaces, type Places } from '../hooks/usePlaces'
import { useProfile } from '../hooks/useProfile'
import { useServer } from '../hooks/useServer'
import { useWork } from '../hooks/useWork'
import '../inbox/Inbox.css'
import { KINDS } from '../inbox/kinds'
import MiniMap from '../map/MiniMap'
import AskClaudeButton from '../ask/AskClaudeButton'
import ScorecardCard from '../scorecard/ScorecardCard'
import NewDraftButton from '../system/NewDraftButton'
import SubSystemGrid from '../system/SubSystemGrid'
import { useOpenWork } from '../system/useOpenWork'
import { WorkRow } from '../system/WorkRow'
import Card, { Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { AgentShape, PlaybookShape, SystemShape, WorkShape } from '../ui/Shapes'
import { ago } from '../utils/clock'
import { agentSubSystem } from '../utils/describeFile'
import { agentLink, fileLink, personLink } from '../utils/links'
import { count, when } from '../utils/when'
import { placeOf, subSystemName, subSystemsRunBy, type AllWork, type WorkItem } from '../utils/workItems'

const FEW = 5
const ASKS = { review: { does: 'Review', pill: null }, changes: { does: 'See what to change', pill: 'Changes asked' }, ready: { does: 'Publish', pill: 'Approved' }, draft: { does: 'Open', pill: null } } as const

function NeedRow({ item }: { item: WorkItem }) {
  const open = useOpenWork()
  const navigate = useNavigate()
  const { does, pill } = ASKS[item.state]
  // Feedback and the publish button are both on the review page, even for your own draft.
  const go = () => item.number === undefined ? void open(item) : void navigate(`/review/${item.system.id}/${item.number}`)
  return (
    <div className="row">
      <WorkShape stalled={!!item.stalledFor} />
      <span className="row-text">
        <b>{item.title}</b>
        <small>{[placeOf(item.system, item.subSystems), !item.mine && `from ${item.by}`, item.changedAt && when(item.changedAt)].filter(Boolean).join(' · ')}</small>
      </span>
      {pill && <Pill tone={item.state === 'ready' ? 'good' : 'warning'}>{pill}</Pill>}
      <Button variant={item.state === 'changes' ? 'secondary' : 'primary'} aria-label={`${does}: ${item.title}`} onClick={go}>{does}</Button>
    </div>
  )
}

const DOES: Record<InboxType, string> = { review_draft: 'Review', approve_action: 'Review', needs_input: 'Answer', take_action: 'Open', agent_issue: 'See what happened', notice: 'Read' }

/** Something a person or an agent put in this person's inbox. */
function AskedRow({ item, places }: { item: InboxItem; places: Places }) {
  const navigate = useNavigate()
  const kind = KINDS[item.type]
  const who = item.from.kind === 'agent' ? places.agent(item.system, item.from.id).name : item.from.name
  return (
    <div className="row">
      <span className={`inbox-icon tone-${kind.tone}`}>{kind.icon}</span>
      <span className="row-text"><b>{item.title}</b><small>{[places.name(item.system, item.subSystem), who && `from ${who}`, ago(item.createdAt)].filter(Boolean).join(' · ')}</small></span>
      <Pill tone={kind.tone}>{kind.label}</Pill>
      <Button aria-label={`${DOES[item.type]}: ${item.title}`} onClick={() => void navigate(`/inbox/${item.id}`)}>{DOES[item.type]}</Button>
    </div>
  )
}

/** A few rows, or a line saying there are none. */
function Rows<T>({ items, none, row }: { items: T[] | undefined; none: string; row: (item: T) => ReactNode }) {
  if (!items) return <p className="card-empty" role="status">Loading…</p>
  return items.length ? <>{items.slice(0, FEW).map(row)}</> : <p className="card-empty">{none}</p>
}

const AgentRow = ({ system, agent }: { system: OpenSystem; agent: Agent }) => (
  <Link className="row" to={agentLink(system.id, agent.id)}>
    <AgentShape state="idle" size={22} />
    <span className="row-text"><b>{agent.name}</b><small>{subSystemName(system, agentSubSystem(agent, system.contents)) ?? system.name} · {count(agent.playbooks.length, 'playbook')}</small></span>
  </Link>
)

interface CardsProps { whole: WholeCompany; work: AllWork | null; login: string; admin: boolean }

/** For whoever runs part of the company: what they run, and the company around it. */
function managerCards({ whole, work, login, admin }: CardsProps) {
  const owned = subSystemsRunBy(whole, login)
  const all = whole.systems.flatMap(system => system.contents.agents.map(agent => ({ system, agent })))
  const theirs = all.filter(({ system, agent }) => owned.some(o => o.system === system && o.id === agentSubSystem(agent, system.contents)))
  const agents = theirs.length ? theirs : all
  return {
    main: (
      <>
        {owned.length > 0 && <Card title="What you run" action={<Link className="quiet-link" to={personLink(login)}>Your page</Link>}><SubSystemGrid owned={owned} /></Card>}
        <Card title="Jump back in" action={<Link className="quiet-link" to="/my-work">See your work</Link>}>
          <Rows items={work?.items.filter(i => i.mine)} none="No drafts in progress." row={i => <WorkRow key={i.key} item={i} />} />
        </Card>
      </>
    ),
    side: (
      <>
        <Card title="Company map" action={<Link className="quiet-link" to="/map">Open map</Link>}><MiniMap systems={whole.systems} /></Card>
        {agents.length > 0 && (
          <Card title={theirs.length ? 'Your agents' : 'Agents'} action={admin && <Link className="quiet-link" to="/agents">See all</Link>}>
            {agents.slice(0, FEW).map(a => <AgentRow key={`${a.system.id} ${a.agent.id}`} {...a} />)}
          </Card>
        )}
      </>
    ),
  }
}

/** For everyone else: their own drafts, the playbooks they own, and the systems they work in. */
function userCards({ whole, work, login }: CardsProps) {
  const name = whole.people.find(p => p.login.toLowerCase() === login.toLowerCase())?.name
  const playbooks = whole.systems.flatMap(system => system.contents.playbooks
    .filter(p => p.owner && [login, name].some(n => n?.toLowerCase() === p.owner!.toLowerCase()))
    .map(playbook => ({ system, playbook })))
  return {
    main: (
      <Card title="Your drafts" action={<Link className="quiet-link" to="/my-work">See your work</Link>}>
        <Rows items={work?.items.filter(i => i.mine)} none="No drafts in progress. Start one to change a playbook or a guide." row={i => <WorkRow key={i.key} item={i} />} />
      </Card>
    ),
    side: (
      <>
        {playbooks.length > 0 && (
          <Card title="Your playbooks">
            {playbooks.slice(0, FEW).map(({ system, playbook: p }) => (
              <Link className="row" key={`${system.id} ${p.id}`} to={fileLink(system.id, p.path)}>
                <PlaybookShape runBy={p.kind === 'sop' ? 'person' : 'system'} size={12} />
                <span className="row-text"><b>{p.name}</b><small>{placeOf(system, p.subSystem ? [p.subSystem] : [])}</small></span>
              </Link>
            ))}
          </Card>
        )}
        <Card title="Your systems">
          {whole.systems.map(s => (
            <Link className="row" key={s.id} to={`/system/${s.id}`}>
              <SystemShape color={s.color} icon={s.icon} size={22} />
              <span className="row-text"><b>{s.name}</b><small>{count(s.contents.playbooks.length, 'playbook')}</small></span>
            </Link>
          ))}
        </Card>
      </>
    ),
  }
}

/** Where Atlas opens: what needs this person first, then what fits their role. */
export default function Home() {
  const whole = useEverySystem()
  const work = useWork(whole)
  const { login, name } = useProfile()
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  const now = new Date()
  const hello = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening'
  const known = whole?.people.find(p => p.login.toLowerCase() === login.toLowerCase())?.name ?? name
  // The server's list has the drafts too. Without it, Atlas shows the drafts it can find by itself.
  const places = usePlaces()
  const inbox = useServer('inbox', [{ group: 'needs-me', limit: 50 }], 60_000)
  const asked = inbox.value?.items
  const found = inbox.failure && !asked ? work?.items.filter(i => i.needsMe) : undefined
  const needs = asked ?? found
  const today = now.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
  const summary = needs && (needs.length ? `${inbox.value?.next ? `${needs.length}+ things` : count(needs.length, 'thing')} ${needs.length === 1 ? 'needs' : 'need'} you` : 'Nothing needs you right now')

  const parts = whole && (role === 'user' ? userCards : managerCards)({ whole, work, login, admin: role === 'admin' })
  return (
    <Page>
      <PageHeader
        title={`${hello}${known ? `, ${known.split(' ')[0]}` : ''}`}
        subtitle={[today, summary].filter(Boolean).join(' · ')}
        actions={<><AskClaudeButton /><NewDraftButton systems={whole?.systems ?? []} /></>}
      />
      {role === 'admin' && <ScorecardCard />}
      {!whole ? <p className="card-empty" role="status">Loading…</p>
        : !whole.systems.length ? <Card title="No systems yet"><p className="card-empty">An admin can give you access to a system. It shows up here once they do.</p></Card>
        : (
          <div className="page-columns">
            <div className="page-column">
              <Card title={needs?.length ? `Needs you · ${needs.length}` : 'Needs you'} action={<Link className="quiet-link" to="/inbox">Open inbox</Link>}>
                {!asked && work?.offline && <p className="card-empty">Atlas couldn’t reach GitHub for every system, so something may be missing.</p>}
                {asked
                  ? <Rows items={asked} none="You’re all caught up." row={i => <AskedRow key={i.id} item={i} places={places} />} />
                  : <Rows items={found} none="You’re all caught up." row={i => <NeedRow key={i.key} item={i} />} />}
              </Card>
              {parts!.main}
            </div>
            <div className="page-column">{parts!.side}</div>
          </div>
        )}
    </Page>
  )
}

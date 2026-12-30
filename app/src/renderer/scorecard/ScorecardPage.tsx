import { useEffect, useState } from 'react'
import type { Scorecard, ScorecardMetric } from '../../shared/api/types'
import AskClaudeButton from '../ask/AskClaudeButton'
import Button from '../components/Button'
import { ChevronDownIcon, RefreshIcon } from '../components/SystemIcons'
import { useToast } from '../components/Toast'
import { useCompanyNow } from '../hooks/useCompany'
import { serverChanged, useServer } from '../hooks/useServer'
import { Pick } from '../operations/Frame'
import Card, { Page } from '../ui/Card'
import Facts from '../ui/Facts'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { MayBeOld, NoAnswerYet } from '../ui/ServerState'
import { amount, dates, day } from '../utils/metrics'
import { when } from '../utils/when'
import SystemNumbers from './SystemNumbers'
import { newest, Progress, reached, shown, Spark, State, WeekBars } from './parts'

interface MetricProps { metric: ScorecardMetric; card: Scorecard }

/** What went wrong with a metric, or what its newest number leaves out. */
function Trouble({ metric, card }: MetricProps) {
  const note = metric.notes[newest(card)]
  return (
    <>
      {metric.lastRead?.error && <p className="metric-problem">The last reading didn’t work: {metric.lastRead.error}</p>}
      {note && <p className="metric-note">{note}</p>}
    </>
  )
}

function change({ metric, card }: MetricProps): string | null {
  const [before, now] = [metric.values[newest(card) - 1], metric.values[newest(card)]]
  if (typeof before !== 'number' || now === null) return null
  return now === before ? 'The same as the week before' : `${now > before ? 'Up' : 'Down'} from ${amount(before, metric.unit)} the week before`
}

function NorthStar({ metric: m, card }: MetricProps) {
  return (
    <section className="card score-north" aria-label={m.name}>
      <div className="score-north-top">
        <div>
          <small className="score-star">North star</small>
          <h2>{m.name}</h2>
          <strong>{shown(m.values[newest(card)], m)}</strong>
          <p>{change({ metric: m, card })}</p>
          <div className="score-so-far"><b>{m.weeklyGoal != null ? `Goal: ${amount(m.weeklyGoal, m.unit)} a week` : `${card.quarter.name} so far`}</b><State metric={m} card={card} /></div>
          <Progress metric={m} card={card} />
          {m.weeklyGoal != null ? <p className="metric-note"><b>{shown(m.total, m)}</b> in {card.quarter.name} so far. {reached(m, card)}.</p> : m.goal !== null && m.total !== null && m.pace !== null
            ? <p className="metric-note"><b>{amount(m.total, m.unit)}</b> of {amount(m.goal, m.unit)}, or {Math.round(m.total / m.goal * 100)}%. The black line is where it should be by now: {amount(m.pace, m.unit)}.</p>
            : <p className="metric-note"><b>{shown(m.total, m)}</b></p>}
          <Trouble metric={m} card={card} />
        </div>
        <WeekBars metric={m} card={card} height={236} />
      </div>
      <p className="score-how"><b>How it’s counted:</b> {m.how} From {m.source}.</p>
    </section>
  )
}

function MetricRow({ metric: m, card }: MetricProps) {
  const [open, setOpen] = useState(false)
  const week = newest(card)
  return (
    <>
      <button type="button" className="score-row" aria-expanded={open} aria-label={`${m.name}, ${shown(m.values[week], m)}`} onClick={() => setOpen(!open)}>
        <span className="score-name"><b>{m.name}</b><State metric={m} card={card} /></span>
        <strong>{shown(m.values[week], m)}</strong>
        <span className="score-before">{shown(m.values[week - 1], m)}</span>
        <Spark metric={m} card={card} />
        <span className="score-total">
          <span><b>{shown(m.total, m)}</b>{m.weeklyGoal != null && `, and ${reached(m, card)}`}{m.goal !== null && m.total !== null && ` of ${amount(m.goal, m.unit)}, or ${Math.round(m.total / m.goal * 100)}%`}</span>
          {m.weeklyGoal == null && <Progress metric={m} card={card} />}
          {m.lastRead?.error && <span className="score-failed">Couldn’t be updated</span>}
        </span>
        <ChevronDownIcon size={18} />
      </button>
      {open && (
        <div className="score-open" role="region" aria-label={`About ${m.name}`}>
          <div>
            <Facts items={[
              ['How it’s counted', m.how], ['Comes from', m.source],
              ['Goal', m.weeklyGoal != null ? `${amount(m.weeklyGoal, m.unit)} or ${m.better === 'higher' ? 'more' : 'less'} each week` : m.goal === null ? 'None yet. Atlas only tracks it.' : `${amount(m.goal, m.unit)} or ${m.better === 'higher' ? 'more' : 'less'} for ${card.quarter.name}`],
              ['Last read', m.lastRead && when(m.lastRead.at)],
            ]} />
            <Trouble metric={m} card={card} />
          </div>
          <WeekBars metric={m} card={card} height={170} />
        </div>
      )}
    </>
  )
}

function WeekTable({ card }: { card: Scorecard }) {
  const weeks = card.weeks.slice(0, card.finishedWeeks)
  return (
    <Card flush title="Week by week" action={<small>Each column is the week that starts on that Monday</small>}>
      <div className="score-scroll">
        <table className="score-table" aria-label="Week by week">
          <thead><tr><th scope="col">Metric</th>{weeks.map(w => <th scope="col" key={w.from}>{day(w.from)}</th>)}<th scope="col">So far</th></tr></thead>
          <tbody>
            {card.metrics.map(m => (
              <tr key={m.id} className={m.northStar ? 'north' : ''}>
                <th scope="row">{m.name}</th>
                {weeks.map((w, i) => <td key={w.from} title={m.notes[i] ?? undefined}>{shown(m.values[i], m)}</td>)}
                <td>{shown(m.total, m)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

/** Asks the server to read every number again, and keeps asking for the card until it has. */
function CheckAgain({ checking, reload }: { checking: boolean; reload: () => Promise<void> }) {
  const { showToast } = useToast()
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    if (!checking) return
    const timer = setInterval(() => void reload(), 3000)
    return () => clearInterval(timer)
  }, [checking, reload])
  const check = async () => {
    setAsking(true)
    const r = await window.api.server.ask('checkScorecard')
    setAsking(false)
    if (!r.ok) showToast(r.error)
    serverChanged()
  }
  const busy = checking || asking
  return <Button icon={<RefreshIcon size={14} />} disabled={busy} onClick={() => void check()}>{busy ? 'Checking…' : 'Check again'}</Button>
}

/** The company's weekly numbers. The server refuses them to anyone who isn't an admin, and Atlas doesn't ask. */
export default function ScorecardPage() {
  const admin = useCompanyNow()?.membership.person.role === 'admin'
  const [quarter, setQuarter] = useState('')
  const loaded = useServer(admin ? 'scorecard' : null, [quarter ? { quarter } : {}], 5 * 60_000)
  const card = loaded.value
  const [star, ...others] = card?.metrics ?? []
  if (!admin) return <Page><PageHeader title="Scorecard" /><Card title="Only for admins"><p className="card-empty">Ask an admin if you need one of these numbers.</p></Card></Page>
  return (
    <Page>
      <PageHeader
        title="Scorecard"
        subtitle={card ? `Week of ${dates(card.weeks[newest(card)])} · ${Math.round(card.finishedWeeks / card.weeks.length * 100)}% of the way through ${card.quarter.name}` : 'How the company is doing, week by week.'}
        status={<Pill>Admins only</Pill>}
        actions={<>{card && card.quarters.length > 1 && <Pick label="Quarter" value={card.quarter.name} options={card.quarters.map(q => [q, q])} onChange={setQuarter} />}{card && <CheckAgain checking={card.checking} reload={loaded.reload} />}<AskClaudeButton /></>}
      />
      {!card ? <NoAnswerYet of={loaded} /> : (
        <>
          <MayBeOld of={loaded} />
          <NorthStar metric={star} card={card} />
          <Card flush title="Supporting metrics" action={<small>Close is within 25% of the goal, at risk is 25 to 50% off, and off target is more than that</small>}>
            <div className="score-scroll">
              <div className="score-rows">
                <div className="score-heads" aria-hidden="true"><span>Metric</span><span>Newest week</span><span>Week before</span><span>Since {day(card.weeks[0].from)}</span><span>{card.quarter.name} so far</span><span /></div>
                {others.map(m => <MetricRow key={m.id} metric={m} card={card} />)}
              </div>
            </div>
          </Card>
          <WeekTable card={card} />
        </>
      )}
      <SystemNumbers />
    </Page>
  )
}

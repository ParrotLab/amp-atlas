import { Link } from 'react-router-dom'
import { useServer } from '../hooks/useServer'
import Card from '../ui/Card'
import { amount, dates } from '../utils/metrics'
import { newest, Progress, shown, State } from './parts'

/** The company's week at a glance, for admins. Left out until there's something to show. */
export default function ScorecardCard() {
  const card = useServer('scorecard', [{}], 5 * 60_000).value
  if (!card) return null
  const week = newest(card)
  const [star, ...others] = card.metrics
  return (
    <Card title="Scorecard" action={<Link className="quiet-link" to="/scorecard">Open scorecard</Link>}>
      <div className="score-home">
        <div>
          <small className="score-star">North star, {dates(card.weeks[week])}</small>
          <b>{star.name}</b>
          <strong>{shown(star.values[week], star)}</strong>
          <Progress metric={star} card={card} />
          <span className="score-home-goal">
            {star.weeklyGoal != null && <small>Goal: {amount(star.weeklyGoal, star.unit)} a week</small>}
            {star.goal !== null && <small>{shown(star.total, star)} of {amount(star.goal, star.unit)} in {card.quarter.name}</small>}
            <State metric={star} card={card} />
          </span>
        </div>
        <ul aria-label="Supporting metrics">
          {others.map(m => <li key={m.id}><span>{m.name}</span><b>{shown(m.values[week], m)}</b><State metric={m} card={card} /></li>)}
        </ul>
      </div>
    </Card>
  )
}

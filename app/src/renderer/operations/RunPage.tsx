import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import type { Run } from '../../shared/api/types'
import Button from '../components/Button'
import ConfirmModal from '../components/ConfirmModal'
import { useToast } from '../components/Toast'
import { useCompanyNow } from '../hooks/useCompany'
import { usePlaces } from '../hooks/usePlaces'
import { serverChanged, useServer } from '../hooks/useServer'
import Card, { Page } from '../ui/Card'
import Facts from '../ui/Facts'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { MayBeOld, NoAnswerYet } from '../ui/ServerState'
import { clockDay, took } from '../utils/clock'
import { isOver, modelName, money, OUTCOME, startedBy, TYPE, whatHappened } from '../utils/runWords'
import { AgentLink, PlaceLinks } from './PlaceLinks'
import RunInboxItem from './RunInboxItem'
import { StatusPill } from './Runs'
import Steps from './Steps'
import { stepsOf } from './stepsOf'
import { useRunEvents } from './useRunEvents'
import './Operations.css'

const number = (n: number | null): string => n === null ? 'Not reported' : n.toLocaleString('en-US')

/** Only admins get `usage`, and Null in it means nobody told Atlas, never zero. */
function Cost({ run }: { run: Run }) {
  const u = run.usage
  if (!u) return null
  const cached = u.cacheReadTokens || u.cacheWriteTokens
  return (
    <Card title="Cost" action={<Pill>Admins only</Pill>}>
      <Facts items={[
        [isOver(run.status) ? 'Cost' : 'Cost so far', u.costUsd === null ? 'Not reported' : money(u.costUsd)],
        ['Budget', u.budgetUsd !== null && `${money(u.budgetUsd)}, then it stops`],
        ['Model', u.model ? modelName(u.model) : 'Not reported'],
        ['Tokens', u.inputTokens === null && u.outputTokens === null ? 'Not reported' : `${number(u.inputTokens)} in · ${number(u.outputTokens)} out`],
        ['Reused', !!cached && `${number(u.cacheReadTokens ?? 0)} read · ${number(u.cacheWriteTokens ?? 0)} saved for later`],
      ]} />
    </Card>
  )
}

/** One run: what the agent did, step by step, what it changed outside Atlas, and what it cost. */
export default function RunPage() {
  const { runId = '' } = useParams()
  const loaded = useServer('run', [runId], 10_000)
  const run = loaded.value
  const { events, error } = useRunEvents(run ? runId : null, !!run && !isOver(run.status))
  const places = usePlaces()
  const { showToast } = useToast()
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  const admin = role === 'admin'
  const [stopping, setStopping] = useState(false)

  if (role === 'user') return <Navigate to="/" replace />
  const back = <Link className="quiet-link" to="/operations">← All runs</Link>
  if (!run) return <Page><div>{back}</div><NoAnswerYet of={loaded} /></Page>

  const stop = async () => {
    setStopping(false)
    const r = await window.api.server.ask('cancelRun', run.id)
    showToast(r.ok ? 'Stopped it. What it already did stays done.' : r.error)
    serverChanged()
  }
  const steps = events ? stepsOf(events) : null
  const agent = places.agent(run.system, run.agent)
  const links = places.parts(run.system, run.subSystem)
  const outside = run.toolCalls.filter(c => c.effect !== 'read')
  const runLink = (id: string | null, words: string) => id && <Link className="quiet-link" to={`/operations/runs/${id}`}>{words}</Link>

  return (
    <Page>
      <div>{back}</div>
      <PageHeader
        title={run.title}
        subtitle={<>
          {agent.name && <><AgentLink places={places} system={run.system} id={run.agent} /> · </>}
          <PlaceLinks places={places} system={run.system} subSystem={run.subSystem} />
          {` · started by ${run.startedBy.id === 'schedule' ? 'a schedule' : startedBy(run.startedBy)}, ${clockDay(run.startedAt ?? run.createdAt)}`}
        </>}
        actions={<>
          {run.outputUrl && <Button onClick={() => window.open(run.outputUrl!)}>Open the result</Button>}
          {run.consoleUrl && <Button onClick={() => window.open(run.consoleUrl!)}>Open in Claude Console</Button>}
          {admin && run.type === 'agent_session' && !isOver(run.status) && <Button variant="danger" onClick={() => setStopping(true)}>Stop this run</Button>}
        </>}
      />
      <MayBeOld of={loaded} />
      <div className="page-columns">
        <div className="page-column">
          <Card title={run.type === 'agent_session' ? 'What the agent did' : 'What happened'} action={<StatusPill status={run.status} />}>
            {run.error && <p className="run-error" role="note">{run.error}</p>}
            {run.summary && <p className="run-summary">{run.summary}</p>}
            {steps?.length ? <Steps steps={steps} dots /> : (
              <p className="card-empty">
                {error ?? (events === null ? 'Loading…'
                  : run.type !== 'agent_session' ? 'This ran outside Atlas, so only its result is here.'
                  : run.status === 'queued' ? 'It hasn’t started yet.'
                  : !run.endedAt ? 'Nothing yet. Steps show up here as the agent works.' : 'No steps were recorded for this run.')}
              </p>
            )}
          </Card>
          <Card title="Actions outside Atlas" action={<Link className="quiet-link" to="/operations/log">Action log</Link>}>
            {outside.length === 0 && <p className="card-empty">{isOver(run.status) ? 'None. It didn’t change or send anything.' : 'None yet.'}</p>}
            {outside.map(c => (
              <div className="row" key={c.id}>
                <span className="row-text"><b>{whatHappened(c)}</b><small>{[clockDay(c.at), c.approvedBy && `approved by ${c.approvedBy.name}`, c.error].filter(Boolean).join(' · ')}</small></span>
                <Pill tone={OUTCOME[c.outcome].tone}>{OUTCOME[c.outcome].label}</Pill>
              </div>
            ))}
          </Card>
        </div>
        <div className="page-column">
          <Card title="Details">
            <Facts items={[
              ['Type', TYPE[run.type]],
              ['Job', run.job && <Link className="quiet-link" to={`/operations?system=${encodeURIComponent(run.system ?? '')}&job=${encodeURIComponent(run.job)}`}>{run.job}</Link>],
              ['System', links[0].link ? <Link className="quiet-link" to={links[0].link}>{links[0].name}</Link> : links[0].name],
              ['Sub-system', links[1] && <Link className="quiet-link" to={links[1].link!}>{links[1].name}</Link>],
              ['Agent', agent.name && (agent.link ? <Link className="quiet-link" to={agent.link}>{agent.name}</Link> : agent.name)],
              ['Playbooks', run.playbooks.length > 0 && run.playbooks.map(p => {
                const { link } = places.playbook(p.system, p.id)
                return <div key={`${p.system} ${p.id}`}>{link ? <Link className="quiet-link" to={link}>{p.name}</Link> : p.name}</div>
              })],
              ['Took', run.startedAt && took(run.startedAt, run.endedAt)],
              ['Tries', run.maxTries > 1 ? `${run.try} of ${run.maxTries}` : String(run.try)],
              ['Earlier try', runLink(run.retryOf, 'Open it')],
              ['Next try', runLink(run.retriedBy, 'Open it')],
              ['Carries on from', runLink(run.continues, 'An earlier run')],
              ['Recorded by', run.source !== 'atlas' && run.source !== 'run' && run.source !== 'claude' && run.source],
            ]} />
          </Card>
          {run.inboxItems.length > 0 && (
            <Card title="In the inbox">
              {run.inboxItems.map(i => <RunInboxItem key={i.id} item={i} />)}
            </Card>
          )}
          <Cost run={run} />
        </div>
      </div>
      <ConfirmModal isOpen={stopping} danger title="Stop this run?" message="The agent stops where it is. What it already did stays done." confirmLabel="Stop it" cancelLabel="Keep it going" onConfirm={() => void stop()} onCancel={() => setStopping(false)} />
    </Page>
  )
}


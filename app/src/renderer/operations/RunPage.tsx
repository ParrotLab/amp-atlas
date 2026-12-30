import { useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import Button from '../components/Button'
import ConfirmModal from '../components/ConfirmModal'
import { useToast } from '../components/Toast'
import { useCompanyNow } from '../hooks/useCompany'
import { usePlaces } from '../hooks/usePlaces'
import { serverChanged, useServer } from '../hooks/useServer'
import Card, { Page } from '../ui/Card'
import Facts from '../ui/Facts'
import PageHeader, { Breadcrumbs } from '../ui/PageHeader'
import Pill from '../ui/Pill'
import { MayBeOld, NoAnswerYet } from '../ui/ServerState'
import { AgentShape } from '../ui/Shapes'
import { clock, clockDay, dayClock, took } from '../utils/clock'
import { jobLink } from '../utils/links'
import { agentState, isOver, modelName, money, OUTCOME, startedBy, STATUS, TYPE, whatHappened } from '../utils/runWords'
import { Stat } from './Frame'
import { AgentLink, PlaybookLink } from './PlaceLinks'
import RunInboxItem from './RunInboxItem'
import RunNeedsYou from './RunNeedsYou'
import Steps from './Steps'
import { stepsOf } from './stepsOf'
import { useRunEvents } from './useRunEvents'
import './Operations.css'

const number = (n: number | null): string => n === null ? 'Not reported' : n.toLocaleString('en-US')

/** One run: what the agent did, step by step, what it changed outside Atlas, and what it cost. */
export default function RunPage() {
  const { runId = '' } = useParams()
  const loaded = useServer('run', [runId], 10_000)
  const run = loaded.value
  const jobs = useServer(run?.job && run.system ? 'jobs' : null, [{ system: run?.system ?? '' }]).value
  const { events, error } = useRunEvents(run ? runId : null, !!run && !isOver(run.status))
  const places = usePlaces()
  const { showToast } = useToast()
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  const admin = role === 'admin'
  const [stopping, setStopping] = useState(false)
  const [params] = useSearchParams()
  // The open one is what can still be acted on. Otherwise the last one says what came of it.
  const issues = run?.inboxItems.filter(i => i.type === 'agent_issue') ?? []
  const issue = useServer(issues.length && role !== 'user' ? 'inboxItem' : null, [(issues.find(i => i.status === 'open') ?? issues.at(-1))?.id ?? ''], 15_000).value
  const needsYou = !!issue && (issue.actions.length > 0 || !!issue.startedRun)

  if (role === 'user') return <Navigate to="/" replace />
  if (!run) return <Page><Breadcrumbs items={[{ label: 'Work Log', to: '/work' }, { label: 'Runs', to: '/operations' }, { label: 'This run' }]} /><NoAnswerYet of={loaded} /></Page>

  const stop = async () => {
    setStopping(false)
    const r = await window.api.server.ask('cancelRun', run.id)
    showToast(r.ok ? 'Stopped it. What it already did stays done.' : r.error)
    serverChanged()
  }
  const steps = events ? stepsOf(events) : null
  const agent = places.agent(run.system, run.agent)
  const [inSystem, inSub] = places.parts(run.system, run.subSystem)
  const jobName = jobs?.find(j => j.id === run.job)?.name ?? run.job
  const toJob = run.job && run.system ? jobLink(run.system, run.job) : null
  const at = dayClock(run.startedAt ?? run.createdAt)
  const by = startedBy(run.startedBy)
  const over = isOver(run.status)
  const usage = run.usage
  const session = run.type === 'agent_session'
  const outside = run.toolCalls.filter(c => c.effect !== 'read')
  const link = (to: string | null, words: string) => to ? <Link className="quiet-link" to={to}>{words}</Link> : words
  const runLink = (id: string | null, words: string) => id && link(`/operations/runs/${id}`, words)
  const tries = run.maxTries > 1 ? `Try ${run.try} of ${run.maxTries}` : null
  const tokens = !usage || (usage.inputTokens === null && usage.outputTokens === null) ? 'Not reported' : `${number(usage.inputTokens)} in · ${number(usage.outputTokens)} out`

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Work Log', to: '/work' }, { label: 'Runs', to: '/operations' }, { label: inSystem.name, to: inSystem.link ?? undefined },
          ...inSub ? [{ label: inSub.name, to: inSub.link ?? undefined }] : [],
          ...toJob ? [{ label: jobName!, to: toJob }] : [], { label: toJob ? at : run.title },
        ]}
        title={run.title} subtitle={`Started by ${by === 'A schedule' ? 'a schedule' : by}${toJob ? '' : `, ${at}`}`}
        actions={<>
          {run.consoleUrl && <Button onClick={() => window.open(run.consoleUrl!)}>Open in Claude Console</Button>}
          {run.outputUrl && <Button variant="primary" onClick={() => window.open(run.outputUrl!)}>Open the result</Button>}
          {admin && session && !over && <Button variant="danger" onClick={() => setStopping(true)}>Stop this run</Button>}
        </>}
      />
      <MayBeOld of={loaded} />
      {needsYou && <RunNeedsYou key={issue.id} item={issue} fixing={params.has('fix')} />}
      <div className="stats three">
        <Stat name="Status" value={STATUS[run.status].label} note={run.markedDone ? `Marked complete by ${run.markedDone.by.name}` : tries ?? (run.status === 'done' && 'On the first try')} />
        <Stat name={over ? 'Took' : 'Going for'} value={run.startedAt ? took(run.startedAt, run.endedAt) : 'Not started'} note={run.startedAt && (run.endedAt ? `${clock(run.startedAt)} to ${clock(run.endedAt)}` : `since ${clock(run.startedAt)}`)} />
        {usage
          ? <Stat name={over ? 'Cost' : 'Cost so far'} value={usage.costUsd === null ? 'Not reported' : money(usage.costUsd)} note={usage.budgetUsd !== null && `of a ${money(usage.budgetUsd)} budget`} />
          : <Stat name="Started by" value={by} />}
      </div>
      <div className="page-columns">
        <div className="page-column">
          {run.inboxItems.length > 0 && (
            <Card title="In the inbox">
              {run.inboxItems.map(i => <RunInboxItem key={i.id} item={i} />)}
            </Card>
          )}
          {/* What went wrong is at the top while someone can still do something about it. */}
          {(run.summary || !needsYou && (over || run.error)) && (
            <Card title="What came out of it">
              {run.markedDone && <p className="run-summary"><b>{run.markedDone.by.name} marked it as complete</b>, {clockDay(run.markedDone.at)}.{run.markedDone.note && ` “${run.markedDone.note}”`}</p>}
              {run.error && !needsYou && <p className="run-error" role="note">{run.error}</p>}
              {run.summary ? <p className="run-summary">{run.summary}</p> : !run.error && !run.markedDone && <p className="card-empty">It didn’t say.</p>}
            </Card>
          )}
          <Card title="What it changed outside Atlas" action={<Link className="quiet-link" to="/operations/log">Action log</Link>}>
            {outside.length === 0 && <p className="card-empty">{over ? 'Nothing. It didn’t change or send anything.' : 'Nothing yet.'}</p>}
            {outside.map(c => (
              <div className="row" key={c.id}>
                <span className="row-text"><b>{whatHappened(c)}</b><small>{[clockDay(c.at), c.approvedBy && `approved by ${c.approvedBy.name}`, c.error].filter(Boolean).join(' · ')}</small></span>
                <Pill tone={OUTCOME[c.outcome].tone}>{OUTCOME[c.outcome].label}</Pill>
              </div>
            ))}
          </Card>
          <Card title="Step by step">
            {steps?.length ? <Steps steps={steps} dots /> : (
              <p className="card-empty">
                {error ?? (events === null ? 'Loading…'
                  : !session ? 'This ran outside Atlas, so only its result is here.'
                  : run.status === 'queued' ? 'It hasn’t started yet.'
                  : !run.endedAt ? 'Nothing yet. Steps show up here as the agent works.' : 'No steps were recorded for this run.')}
              </p>
            )}
          </Card>
        </div>
        <div className="page-column">
          <Card title="Where it belongs">
            <Facts items={[
              ['Job', jobName && link(toJob, jobName)],
              ['System', link(inSystem.link, inSystem.name)],
              ['Sub-system', inSub && link(inSub.link, inSub.name)],
              ['Agent', agent.name && <span className="name-cell"><AgentShape state={agentState(run.status)} size={13} /><AgentLink places={places} system={run.system} id={run.agent} className="quiet-link" /></span>],
              [run.playbooks.length > 1 ? 'Playbooks' : 'Playbook', run.playbooks.length > 0 && run.playbooks.map(p => <div key={`${p.system} ${p.id}`}><PlaybookLink places={places} system={p.system} id={p.id} name={p.name} className="quiet-link" /></div>)],
              ['Started by', by],
            ]} />
          </Card>
          <Card title="More about this run">
            <Facts items={[
              ['Type', TYPE[run.type]],
              ['Model', usage && (usage.model ? modelName(usage.model) : 'Not reported')],
              ['Tokens', usage && tokens],
              ['Reused', !!usage && !!(usage.cacheReadTokens || usage.cacheWriteTokens) && `${number(usage.cacheReadTokens ?? 0)} read · ${number(usage.cacheWriteTokens ?? 0)} saved for later`],
              ['Budget', !!usage && usage.budgetUsd !== null && `${money(usage.budgetUsd)}, then it stops`],
              ['Earlier try', runLink(run.retryOf, 'Open it')],
              ['Next try', runLink(run.retriedBy, 'Open it')],
              ['Carries on from', runLink(run.continues, 'An earlier run')],
              ['Recorded by', run.source !== 'atlas' && run.source !== 'run' && run.source !== 'claude' && run.source],
            ]} />
          </Card>
        </div>
      </div>
      <ConfirmModal isOpen={stopping} danger title="Stop this run?" message="The agent stops where it is. What it already did stays done." confirmLabel="Stop it" cancelLabel="Keep it going" onConfirm={() => void stop()} onCancel={() => setStopping(false)} />
    </Page>
  )
}


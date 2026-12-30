import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { ANSWERS, BREAKTHROUGH_STATUS, partOf, progressOf, type PlanLink } from '../../shared/planning/planning'
import Button from '../components/Button'
import type { WholeCompany } from '../hooks/useEverySystem'
import { DraftBar } from '../planning/DraftBar'
import NewPlan from '../planning/NewPlan'
import { breakthroughForClaude, breakthroughStatus, longDate, type AllPlans, type BreakthroughPlan } from '../planning/planItems'
import PlanDocument from '../planning/PlanDocument'
import { BriefsCard, CopyForClaude, LinksCard, NumberSource, Owners, PlaceShapes, PropertiesCard, Systems } from '../planning/PlanParts'
import ProjectTable, { Bar } from '../planning/ProjectTable'
import { useAddLink, useOpenEditor, usePlanDraft, useStartDraft, useVersion } from '../planning/usePlanDraft'
import { useBriefs, usePlanning } from '../planning/usePlanning'
import { metricChoices } from '../planning/liveNumbers'
import { setProperty } from '../planning/planWrite'
import PushChanges from '../planning/PushChanges'
import Card, { Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import type { AllWork } from '../utils/workItems'

function Breakthrough({ live, plans, work, whole, reload }: { live: BreakthroughPlan; plans: AllPlans; work: AllWork; whole: WholeCompany; reload: ReturnType<typeof usePlanning>['reload'] }) {
  const version = useVersion(live, plans.mine.breakthroughs, work)
  const { shown: b, current, editing } = version
  const start = useStartDraft()
  const addLink = useAddLink()
  const openEditor = useOpenEditor()
  const draft = usePlanDraft(b, b.path, reload)
  const briefs = useBriefs(whole, work, b.title)
  const [opening, setOpening] = useState(false)
  const [adding, setAdding] = useState(false)
  const projects = plans.projects.filter(p => partOf(p, b))
  const status = breakthroughStatus(b)
  const add = (link: PlanLink) => addLink(link, { item: b, version, path: b.path, change: draft.change })
  const progress = progressOf(b)
  const makeEdits = async () => {
    if (opening) return
    setOpening(true)
    const made = await start(b.system, `Edits to ${b.title}`.slice(0, 60), b.key)
    setOpening(false)
    if (made) version.show(made.branch)
  }
  const set = (key: string, value: string) => void draft.change(b.from, b.path, source => setProperty(source, key, value), `Change ${key} of ${b.title}`)
  const metrics = metricChoices(whole.systems)

  return (
    <Page>
      <PageHeader
        title={b.title}
        crumbs={[{ label: 'Planning', to: '/planning' }, { label: 'Breakthrough' }]}
        shape={<PlaceShapes places={b.places} size={40} />}
        actions={
          <>
            <CopyForClaude text={async () => breakthroughForClaude(b, projects)} />
            {!editing && !version.goOn && <Button variant="primary" disabled={opening} onClick={() => void makeEdits()}>{opening ? 'Opening…' : 'Make edits'}</Button>}
          </>
        }
      />
      <DraftBar
        version={version} onEditor={() => { if (current) void openEditor(b.system, current.branch, b.path) }}
        push={current && <PushChanges
          key={current.branch} system={b.system} current={current} draft={draft}
          onEditor={at => void openEditor(b.system, current.branch, at ?? b.path)}
          onPublished={async () => { await reload(b.system); version.leave(current.branch) }}
        />}
      />
      <div className="page-columns plan-columns">
        <div className="page-column">
          <PlanDocument draft={draft} path={b.path} header={b.question ? (
            <div className="plan-number"><dl><div><dt>Answer so far</dt><dd className="date">{b.answer ?? ANSWERS[0]}</dd></div>{b.nextCheck && <div><dt>Next check</dt><dd className="date">{longDate(b.nextCheck)}</dd></div>}</dl></div>
          ) : (
            <div className="plan-number">
              <dl>
                {b.now && <div><dt>Now</dt><dd>{b.now}</dd></div>}
                {b.target && <div><dt>Target</dt><dd>{b.target}</dd></div>}
                {b.by && <div><dt>By</dt><dd className="date">{longDate(b.by)}</dd></div>}
              </dl>
              {progress && <Bar {...progress} done={b.phase === 'completed'} />}
              {b.measure && <p>{b.measure}</p>}
              <NumberSource b={b} />
            </div>
          )} />
          <Card title={`Projects ${projects.length || ''}`} action={<button type="button" className="plan-text-button" onClick={() => setAdding(true)}>Add a project</button>}>
            {projects.length ? <ProjectTable projects={projects} plans={plans} whole={whole} columns={['status', 'ends', 'owner']} /> : <p className="card-empty">No projects yet.</p>}
          </Card>
        </div>
        <aside className="page-column">
          <PropertiesCard hasDraft={!!version.goOn} onSet={editing ? set : undefined} rows={[
            { name: 'Status', value: <Pill tone={status.tone}>{status.label}</Pill>, edit: { key: 'status', value: status.label, options: Object.values(BREAKTHROUGH_STATUS), required: true } },
            { name: 'System', value: <Systems places={b.places} /> },
            { name: 'Owners', value: <Owners whole={whole} owners={b.owners} />, edit: { key: 'owner', value: b.owners.join(', '), hint: 'Put a comma between names' } },
            { name: 'Quarter', value: b.quarter, edit: { key: 'quarter', value: b.quarter ?? '', hint: 'Like Q1 2027' } },
            { name: 'Next check', value: b.nextCheck && longDate(b.nextCheck), edit: { key: 'next-check', value: b.nextCheck ?? '', type: 'date' } },
            ...(b.question || editing ? [{ name: 'Answer so far', value: b.answer ?? ANSWERS[0], edit: { key: 'answer', value: b.answer ?? '', options: ANSWERS } }] : []),
            ...(b.question && !editing ? [] : [
              { name: 'Metric', value: b.live ? `${b.live.summary.name} (${b.live.system.name})` : b.metric ?? 'Typed by hand', edit: { key: 'metric', value: b.metric ?? '', options: metrics.map(m => m.id), labels: Object.fromEntries(metrics.map(m => [m.id, m.name])) } },
              { name: 'Now', value: b.now, ...(!b.live && { edit: { key: 'now', value: b.now ?? '', hint: 'Like 72%' } }) },
              { name: 'Target', value: b.target, edit: { key: 'target', value: b.target ?? '', hint: 'Like 80%' } },
              { name: 'By', value: b.by && longDate(b.by), edit: { key: 'by', value: b.by ?? '', type: 'date' as const } },
              { name: 'What it counts', value: b.measure, edit: { key: 'measure', value: b.measure ?? '', type: 'long' as const } },
            ]),
            { name: 'Order', value: b.order, edit: { key: 'order', value: b.order === null ? '' : String(b.order), hint: '1 comes first on Planning' } },
          ]} />
          <LinksCard links={b.links} onAdd={add} />
          <BriefsCard briefs={briefs} />
        </aside>
      </div>
      {adding && <NewPlan kind="project" systems={whole.systems} plans={plans} forBreakthrough={b.id} onClose={() => setAdding(false)} />}
    </Page>
  )
}

/** A breakthrough's page. */
export default function BreakthroughPage() {
  const { systemId = '', '*': path = '' } = useParams()
  const { whole, work, plans, reload } = usePlanning()
  if (!whole || !work || !plans) return <Page><p className="card-empty" role="status">Loading…</p></Page>
  const found = plans.breakthroughs.find(b => b.system.id === systemId && b.path === path)
  if (!found) return <Page><PageHeader title="This breakthrough isn’t here" subtitle="It may have been renamed, moved or deleted. One that isn’t published yet only shows for the person who’s writing it." crumbs={[{ label: 'Planning', to: '/planning' }, { label: 'Breakthrough' }]} /></Page>
  return <Breakthrough key={found.key} live={found} plans={plans} work={work} whole={whole} reload={reload} />
}

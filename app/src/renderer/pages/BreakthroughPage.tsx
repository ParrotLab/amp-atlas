import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { partOf, progressOf, type PlanLink } from '../../shared/planning/planning'
import Button from '../components/Button'
import { useCompanyNow } from '../hooks/useCompany'
import type { WholeCompany } from '../hooks/useEverySystem'
import { DraftBar } from '../planning/DraftBar'
import NewPlan from '../planning/NewPlan'
import { breakthroughForClaude, breakthroughStatus, longDate, type AllPlans, type BreakthroughPlan } from '../planning/planItems'
import PlanDocument from '../planning/PlanDocument'
import { BriefsCard, CopyForClaude, LinksCard, Owners, PlaceShapes, PropertiesCard, Systems } from '../planning/PlanParts'
import ProjectTable, { Bar } from '../planning/ProjectTable'
import { useAddLink, useOpenEditor, usePlanDraft, useStartDraft, useVersion } from '../planning/usePlanDraft'
import { useBriefs, usePlanning } from '../planning/usePlanning'
import StartWork from '../start/StartWork'
import Card, { Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import type { AllWork } from '../utils/workItems'

function Breakthrough({ live, plans, work, whole, reload }: { live: BreakthroughPlan; plans: AllPlans; work: AllWork; whole: WholeCompany; reload: ReturnType<typeof usePlanning>['reload'] }) {
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  const version = useVersion(live, plans.mine.breakthroughs, work)
  const { shown: b, current } = version
  const start = useStartDraft()
  const addLink = useAddLink()
  const openEditor = useOpenEditor()
  const draft = usePlanDraft(b, b.path, reload)
  const briefs = useBriefs(whole, work, b.title)
  const [starting, setStarting] = useState(false)
  const [adding, setAdding] = useState(false)
  const projects = plans.projects.filter(p => partOf(p, b))
  const status = breakthroughStatus(b)
  const add = (link: PlanLink) => addLink(link, { item: b, version, path: b.path, change: draft.change })
  const progress = progressOf(b)
  const startDraft = async (_: string, title: string) => {
    const made = await start(b.system, title, b.key)
    if (made) await openEditor(b.system, made.branch, b.path)
    return made
  }

  return (
    <Page>
      <PageHeader
        title={b.title}
        crumbs={[role === 'user' ? { label: 'Work', to: '/work' } : { label: 'Planning', to: '/planning' }, { label: 'Breakthrough' }]}
        shape={<PlaceShapes places={b.places} size={40} />}
        actions={
          <>
            <CopyForClaude text={async () => breakthroughForClaude(b, projects)} />
            {!version.goOn && <Button variant={b.phase === 'completed' ? 'outline' : 'primary'} onClick={() => setStarting(true)}>Start a draft</Button>}
          </>
        }
      />
      <DraftBar version={version} onEditor={() => { if (current) void openEditor(b.system, current.branch, b.path) }} />
      <div className="page-columns plan-columns">
        <div className="page-column">
          <PlanDocument draft={draft} path={b.path} header={(b.now || b.target || b.by) && (
            <div className="plan-number">
              <dl>
                {b.now && <div><dt>Now</dt><dd>{b.now}</dd></div>}
                {b.target && <div><dt>Target</dt><dd>{b.target}</dd></div>}
                {b.by && <div><dt>By</dt><dd className="date">{longDate(b.by)}</dd></div>}
              </dl>
              {progress && <Bar {...progress} done={b.phase === 'completed'} />}
              {b.measure && <p>{b.measure}</p>}
            </div>
          )} />
          <Card title={`Projects ${projects.length || ''}`} action={<button type="button" className="plan-text-button" onClick={() => setAdding(true)}>Add a project</button>}>
            {projects.length ? <ProjectTable projects={projects} plans={plans} columns={['status', 'ends', 'owner']} /> : <p className="card-empty">No projects yet.</p>}
          </Card>
        </div>
        <aside className="page-column">
          <PropertiesCard inDraft={!!current} rows={[
            { name: 'Status', value: <Pill tone={status.tone}>{status.label}</Pill> },
            { name: 'System', value: <Systems places={b.places} /> },
            { name: 'Owners', value: <Owners whole={whole} owners={b.owners} /> },
            { name: 'Quarter', value: b.quarter },
            { name: 'Next check', value: b.nextCheck && longDate(b.nextCheck) },
            { name: 'Now', value: b.now },
            { name: 'Target', value: b.target },
            { name: 'By', value: b.by && longDate(b.by) },
            { name: 'What it counts', value: b.measure },
          ]} />
          <LinksCard links={b.links} onAdd={add} />
          <BriefsCard briefs={briefs} />
        </aside>
      </div>
      {starting && <StartWork systems={[b.system]} onCreate={startDraft} onClose={() => setStarting(false)} />}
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

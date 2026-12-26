import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { partOf, progressOf, STATUS } from '../../shared/planning/planning'
import { useCompanyNow } from '../hooks/useCompany'
import type { WholeCompany } from '../hooks/useEverySystem'
import { DraftBar, DraftButton } from '../planning/DraftBar'
import NewPlan, { quarterOf } from '../planning/NewPlan'
import { breakthroughForClaude, breakthroughStatus, longDate, type AllPlans, type BreakthroughPlan } from '../planning/planItems'
import PlanDocument from '../planning/PlanDocument'
import { BriefsCard, CopyForClaude, DateProperty, Editing, LinksCard, NotSet, OwnersProperty, Pick, PlaceShapes, Property, SystemsProperty, TextProperty } from '../planning/PlanParts'
import { setProperties, type PropertyChange } from '../planning/planWrite'
import ProjectTable, { Bar } from '../planning/ProjectTable'
import { usePlanDraft, useStartDraft, useVersion } from '../planning/usePlanDraft'
import { useBriefs, usePlanning } from '../planning/usePlanning'
import StartWork from '../start/StartWork'
import Card, { Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import Pill from '../ui/Pill'
import type { AllWork } from '../utils/workItems'

/** This quarter and the ones around it, newest last. */
function quarters(now = new Date()): string[] {
  return [-1, 0, 1, 2, 3].map(n => quarterOf(new Date(now.getFullYear(), now.getMonth() + n * 3, 1)))
}

function Breakthrough({ live, plans, work, whole, reload }: { live: BreakthroughPlan; plans: AllPlans; work: AllWork; whole: WholeCompany; reload: ReturnType<typeof usePlanning>['reload'] }) {
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  const version = useVersion(live, plans.mine.breakthroughs, work)
  const { shown: b, current } = version
  const start = useStartDraft()
  const draft = usePlanDraft(b, b.path, reload)
  const briefs = useBriefs(whole, work, b.title)
  const [starting, setStarting] = useState(false)
  const [adding, setAdding] = useState(false)
  const projects = plans.projects.filter(p => partOf(p, b))
  const status = breakthroughStatus(b)
  const set = (change: PropertyChange) => void draft.change([{ path: b.path, edit: source => setProperties(source, change) }])
  const progress = progressOf(b)
  const startDraft = async (_: string, title: string) => {
    const made = await start(b.system, title, b.key)
    if (made) version.show(made.branch)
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
            <CopyForClaude text={async () => { await draft.doc.flush(); return breakthroughForClaude(b, projects) }} />
            {!current && <DraftButton open={version.open} quiet={b.phase === 'completed'} onOpen={version.show} onStart={() => setStarting(true)} />}
          </>
        }
      />
      {current && <DraftBar draft={current} published={version.published} onLive={() => version.show(null)} onEditor={() => void draft.openEditor(b.path)} onSend={() => void draft.openEditor(b.path, true)} />}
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
          <Editing.Provider value={!!current}>
            <Card title="Properties">
              <dl className="plan-properties">
                <Property name="Status"><Pick label="Status" options={['Planned', 'In progress', 'Paused', 'Completed']} chosen={[status.label]} onPick={([picked]) => {
                  if (picked) set({ status: picked === 'Planned' ? STATUS.planned : picked === 'Paused' ? STATUS.paused : picked === 'Completed' ? STATUS.completed : STATUS.progress })
                }}><Pill tone={status.tone}>{status.label}</Pill></Pick></Property>
                <Property name="System"><SystemsProperty whole={whole} places={b.places} onChange={systems => set({ systems, system: null })} /></Property>
                <Property name="Owners"><OwnersProperty whole={whole} owners={b.owners} onChange={owners => set({ owners: owners.length ? owners : null, owner: null })} /></Property>
                <Property name="Quarter"><Pick label="Quarter" options={[...new Set([...(b.quarter ? [b.quarter] : []), ...quarters()])]} chosen={b.quarter ? [b.quarter] : []} onPick={([picked]) => set({ quarter: picked ?? null })}>{b.quarter ?? <NotSet />}</Pick></Property>
                <Property name="Next check"><DateProperty label="Next check" value={b.nextCheck} onChange={date => set({ 'next-check': date })} /></Property>
                <Property name="Now"><TextProperty label="Now" placeholder="Like 72%" value={b.now} onChange={now => set({ now })} /></Property>
                <Property name="Target"><TextProperty label="Target" placeholder="Like 80%" value={b.target} onChange={target => set({ target })} /></Property>
                <Property name="By"><DateProperty label="By" value={b.by} onChange={by => set({ by })} /></Property>
                <Property name="What it counts"><TextProperty label="What it counts" placeholder="And where it comes from" value={b.measure} onChange={measure => set({ measure })} /></Property>
              </dl>
            </Card>
            <LinksCard links={b.links} onChange={links => set({ links })} />
          </Editing.Provider>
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

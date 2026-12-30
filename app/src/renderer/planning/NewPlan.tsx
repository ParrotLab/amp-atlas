import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BREAKTHROUGH_STATUS, breakthroughPath, STATUS, WHOLE_COMPANY } from '../../shared/planning/planning'
import { updatedToday } from '../../shared/system/updated'
import Button from '../components/Button'
import Input from '../components/Input'
import Modal from '../components/Modal'
import Select from '../components/Select'
import { useToast } from '../components/Toast'
import type { OpenSystem } from '../hooks/useEverySystem'
import { useProfile } from '../hooks/useProfile'
import { workChanged } from '../hooks/useWork'
import { logCrumb } from '../utils/breadcrumb'
import { registerDraft } from '../utils/draftStore'
import { breakthroughLink, projectLink } from '../utils/links'
import { draftNameFor, filesFor } from '../utils/newItem'
import { metricChoices } from './liveNumbers'
import { slugOf, today, type AllPlans } from './planItems'
import { newBreakthrough, setProperties } from './planWrite'

interface Props {
  kind: 'project' | 'breakthrough'
  systems: OpenSystem[]
  plans: AllPlans
  /** The breakthrough it's for, when it's added from one. */
  forBreakthrough?: string
  onClose: () => void
}

/** Start a project or breakthrough. It's made in a draft, with the headings to fill in. */
export default function NewPlan({ kind, systems, plans, forBreakthrough, onClose }: Props) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { name: by } = useProfile()
  const part = plans.breakthroughs.find(b => b.id === forBreakthrough)
  const [name, setName] = useState('')
  const [about, setAbout] = useState('')
  const [chosen, setChosen] = useState((part?.system ?? systems[0]).id)
  const [subSystem, setSubSystem] = useState('')
  const [breakthrough, setBreakthrough] = useState(forBreakthrough ?? '')
  const [ends, setEnds] = useState('')
  const [metric, setMetric] = useState('')
  const [target, setTarget] = useState('')
  const [company, setCompany] = useState(false)
  const [working, setWorking] = useState(false)
  const system = systems.find(s => s.id === chosen) ?? systems[0]
  const subs = system.contents.subSystems
  const slug = slugOf(name)
  const metrics = metricChoices(systems)
  const taken = kind === 'breakthrough' && plans.breakthroughs.some(b => b.system.id === system.id && b.id === slug)

  const filesToMake = async () => {
    const mine = { owner: by || null, status: kind === 'project' ? STATUS['to-shape'] : BREAKTHROUGH_STATUS.planned, systems: company ? WHOLE_COMPANY : null }
    if (kind === 'breakthrough') return [{ path: breakthroughPath(slug), content: newBreakthrough(name.trim(), about, { ...mine, quarter: quarterOf(new Date()), metric: metric || null, target: target.trim() || null, order: String(Math.max(0, ...plans.breakthroughs.map(b => b.order ?? 0)) + 1) }) }]
    const { standards = {} } = await window.api.system.standards(system.folder)
    const files = filesFor({ kind: 'project', name, purpose: about, subSystem, runMode: 'interactive' }, { system: system.companyId ?? system.id, updated: updatedToday(by), standards })
    return files.map((f, i) => i ? f : { ...f, content: setProperties(f.content, { ...mine, breakthrough: breakthrough || null, description: about.trim().split(/\n/)[0] || null, started: today(), ends: ends || null }) ?? f.content })
  }
  const create = async () => {
    if (!slug || taken || working) return
    setWorking(true)
    const files = await filesToMake()
    const title = draftNameFor(name)
    const draft = files.length ? await window.api.drafts.create(system.folder, title.slice(0, 60)) : null
    if (!draft?.ok || !draft.branch || !draft.folder) { showToast(`Couldn’t create it. ${draft?.error ?? ''}`); setWorking(false); return }
    for (const f of files) {
      const r = await window.api.fs.createFile(`${draft.folder}/${f.path}`, f.content)
      if (r.ok) continue
      // Nothing else is in this draft yet, so there's nothing to lose by taking it away again.
      await window.api.git.discard(draft.folder)
      await window.api.git.deleteBranch(system.folder, draft.branch)
      showToast(r.error ?? 'Couldn’t create it. Try another name.')
      setWorking(false)
      return
    }
    logCrumb(`added a ${kind}`)
    registerDraft(system.id, draft.branch, title)
    workChanged()
    onClose()
    const { path } = files[0]
    void navigate(kind === 'breakthrough' ? breakthroughLink(system.id, path) : projectLink(system.id, path.replace(/\/[^/]+$/, ''), 'pitch'))
  }

  return (
    <Modal
      isOpen onClose={onClose} maxWidth={540}
      title={kind === 'project' ? 'New project' : 'New breakthrough'}
      subtitle="It starts as your own draft. Everyone else sees it once it’s approved."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!slug || taken || working} onClick={() => void create()}>{working ? 'Creating…' : 'Create'}</Button></>}
    >
      <form className="plan-new" onSubmit={e => { e.preventDefault(); void create() }}>
        <label><span>Name</span><Input autoFocus maxLength={90} value={name} onChange={e => setName(e.target.value)} placeholder={kind === 'project' ? 'What gets made or changed' : 'The big change you want this quarter'} /></label>
        {taken && <p role="alert">{system.name} already has a breakthrough with this name.</p>}
        <label><span>{kind === 'project' ? 'What problem does it solve?' : 'In one sentence'} <small>Optional</small></span><textarea rows={3} maxLength={1000} value={about} onChange={e => setAbout(e.target.value)} /></label>
        {systems.length > 1 && <div><span>Kept in</span><Select required label="Kept in" value={system.id} options={systems.map(s => s.id)} labels={Object.fromEntries(systems.map(s => [s.id, s.name]))} onChange={id => { setChosen(id); setSubSystem('') }} /></div>}
        {kind === 'project' && subs.length > 0 && <div><span>Sub-system <small>Optional</small></span><Select label="Sub-system" value={subSystem} options={subs.map(s => s.id)} labels={Object.fromEntries(subs.map(s => [s.id, s.name]))} onChange={setSubSystem} /></div>}
        {kind === 'project' && plans.breakthroughs.length > 0 && <div><span>Breakthrough <small>Optional</small></span><Select label="Breakthrough" value={breakthrough} options={plans.breakthroughs.map(b => b.id)} labels={Object.fromEntries(plans.breakthroughs.map(b => [b.id, b.title]))} onChange={setBreakthrough} /></div>}
        {kind === 'project' && <label><span>End date <small>Optional</small></span><Input type="date" value={ends} onChange={e => setEnds(e.target.value)} /></label>}
        {kind === 'breakthrough' && <>
          <div><span>How will you measure it?</span><Select label="How will you measure it?" placeholder="It’s a question, not a number" value={metric} options={metrics.map(m => m.id)} labels={Object.fromEntries(metrics.map(m => [m.id, m.name]))} onChange={setMetric} />
            <small>{metrics.length ? 'These are the numbers Atlas already measures. It keeps the one you choose up to date.' : 'No system sends Atlas any numbers yet.'}</small></div>
          <label><span>Target <small>{metric ? 'Leave it empty to use the metric’s own goal' : 'Optional, like 80%'}</small></span><Input value={target} onChange={e => setTarget(e.target.value)} /></label>
        </>}
        <label className="plan-check"><input type="checkbox" checked={company} onChange={e => setCompany(e.target.checked)} /><span>It’s for the whole company, not one system</span></label>
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}

export const quarterOf = (date: Date): string => `Q${Math.floor(date.getMonth() / 3) + 1} ${date.getFullYear()}`

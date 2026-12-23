import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Button from '../components/Button'
import { ChevronDownIcon } from '../components/SystemIcons'
import { useCompanyNow } from '../hooks/useCompany'
import { managerOf, nameOf, useEverySystem, type OpenSystem } from '../hooks/useEverySystem'
import { useMetrics } from '../hooks/useMetrics'
import FocusMap from '../map/FocusMap'
import { layOutCompany, type MapNode, type NodeKind } from '../map/layout'
import MapCanvas from '../map/MapCanvas'
import MapCard, { pageOf } from '../map/MapCard'
import MapList from '../map/MapList'
import { headlineInWords } from '../system/Metrics'
import { AgentShape, CompanyShape, PersonShape, PlaybookShape, SubSystemShape, SystemShape } from '../ui/Shapes'
import { mapLink } from '../utils/links'
import { count } from '../utils/when'
import type { WholeCompany } from '../hooks/useEverySystem'

const LIST_KEY = 'amp-map-as-list'
const DEPTHS: { name: string; kinds: NodeKind[] }[] = [
  { name: 'Systems', kinds: ['company', 'system'] },
  { name: 'Sub-systems', kinds: ['sub-system'] },
  { name: 'Agents', kinds: ['agent'] },
  { name: 'Playbooks', kinds: ['playbook', 'sop'] },
]

function Rings({ whole, company }: { whole: WholeCompany; company: string }) {
  const navigate = useNavigate()
  const [depth, setDepth] = useState(DEPTHS.length - 1)
  const [selected, setSelected] = useState<string | null>(null)
  const { nodes: all, rings } = useMemo(() => layOutCompany(company, whole.systems), [company, whole.systems])
  const nodes = useMemo(() => {
    const kinds = DEPTHS.slice(0, depth + 1).flatMap(d => d.kinds)
    return all.filter(n => kinds.includes(n.kind))
  }, [all, depth])
  const bounds = useMemo(() => {
    const furthest = [rings.system, rings['sub-system'], rings.agent, rings.playbook][depth]
    return { left: -furthest - 100, right: furthest + 100, top: -furthest - 60, bottom: furthest + 100 }
  }, [rings, depth])
  const metrics = useMetrics(whole.systems)
  const systemOf = (n: MapNode) => whole.systems.find(s => s.id === n.systemId)
  const node = nodes.find(n => n.key === selected)
  const system = node && systemOf(node)

  const draw = (n: MapNode) => {
    const s = systemOf(n)
    switch (n.kind) {
      case 'company': return <CompanyShape size={64} />
      case 'system': return <><SystemShape color={s!.color} icon={s!.icon} size={62} /><span className="map-name strong">{n.name}</span></>
      case 'sub-system': {
        const manager = nameOf(whole.people, managerOf(s!, n.id) ?? '')
        return <><SubSystemShape color={s!.color} size={40} />{manager && <span className="map-badge"><PersonShape name={manager} size={18} /></span>}<span className="map-name strong">{n.name}</span></>
      }
      case 'agent': return <><AgentShape state="idle" size={24} /><span className="map-name">{n.name}</span></>
      default: return <PlaybookShape runBy={n.kind === 'sop' ? 'person' : 'system'} size={10} />
    }
  }
  const describe = (n: MapNode) => {
    const s = systemOf(n)
    return n.kind === 'company' ? `${n.name}, ${count(whole.systems.length, 'system')}`
      : n.kind === 'system' ? `${n.name}, system, ${count(s!.contents.subSystems.length, 'sub-system')}`
      : `${n.name}, ${n.kind === 'sop' ? 'SOP' : n.kind}, in ${[s!.name, n.kind === 'sub-system' && headlineInWords(metrics.read(s!, n.id))].filter(Boolean).join(', ')}`
  }

  return (
    <>
      <div className="map-depth" role="group" aria-label="How much to show">
        <span>Show</span>
        {DEPTHS.map((d, i) => <button key={d.name} type="button" aria-pressed={i <= depth} aria-current={i === depth ? 'true' : undefined} onClick={() => { setSelected(null); setDepth(i) }}><i />{d.name}</button>)}
      </div>
      <MapCanvas
        label="Company map" nodes={nodes} bounds={bounds} selected={selected} draw={draw} describe={describe}
        color={n => systemOf(n)?.color} line={(from, to) => `M${from.x} ${from.y}L${to.x} ${to.y}`}
        onSelect={n => setSelected(n && n.kind !== 'company' ? n.key : null)}
        onOpen={n => { const to = pageOf(n, systemOf(n)); if (to) void navigate(to) }}
        behind={Object.values(rings).slice(0, depth + 1).map(r => <circle key={r} className="map-ring" r={r} />)}
      />
      <div className="map-legend" aria-hidden="true">
        <span><SubSystemShape size={14} />Sub-system</span>
        <span><AgentShape state="idle" size={13} />Agent</span>
        <span><PlaybookShape runBy="system" size={9} />Playbook</span>
        <span><PlaybookShape runBy="person" size={9} />SOP, run by a person</span>
      </div>
      {node && system && <MapCard node={node} system={system} people={whole.people} onClose={() => setSelected(null)} />}
    </>
  )
}

/** The system's name, which opens a list of the others. */
function SwitchSystem({ system, systems }: { system: OpenSystem; systems: OpenSystem[] }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const go = (to: string) => { setOpen(false); void navigate(to) }
  return (
    <div className="map-switch" onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
      <h1><button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}><SystemShape color={system.color} icon={system.icon} size={20} />{system.name}<ChevronDownIcon size={18} /></button></h1>
      {open && (
        <>
          <div className="map-switch-back" onClick={() => setOpen(false)} />
          <div className="map-switch-menu" role="menu" aria-label="Focus on a system">
            {systems.map(s => (
              <button key={s.id} type="button" role="menuitem" className={s === system ? 'here' : ''} onClick={() => go(mapLink(s.id))}>
                <SystemShape color={s.color} icon={s.icon} size={16} /><span className="row-text"><b>{s.name}</b><small>{count(s.contents.subSystems.length, 'sub-system')}</small></span>
              </button>
            ))}
            <button type="button" role="menuitem" onClick={() => go('/map')}>↩ Back to the whole company</button>
          </div>
        </>
      )}
    </div>
  )
}

/** The whole company in rings, or one system on its own. Both can be read as a list instead. */
export default function CompanyMap() {
  const { systemId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const whole = useEverySystem()
  const company = useCompanyNow()?.membership.company ?? 'Your company'
  const [asList, setAsList] = useState(() => localStorage.getItem(LIST_KEY) === 'on')
  useEffect(() => { localStorage.setItem(LIST_KEY, asList ? 'on' : 'off') }, [asList])

  const system = whole?.systems.find(s => s.id === systemId)
  if (whole && systemId && !system) return <Navigate to="/map" replace />
  const facts = system && [count(system.contents.subSystems.length, 'sub-system'), count(system.contents.agents.length, 'agent'), count(system.contents.playbooks.length, 'playbook')].join(' · ')

  return (
    <div className="map-page">
      <header className="map-head">
        <div>
          {system ? <><Link className="map-back" to="/map">← Company map</Link><SwitchSystem key={system.id} system={system} systems={whole!.systems} /></> : <h1>Company map</h1>}
          <p>{system ? facts : 'Choose anything to see what it is. Scroll to zoom, drag to move.'}</p>
        </div>
        <div className="map-head-actions">
          <Button onClick={() => setAsList(l => !l)}>{asList ? 'Show as a map' : 'Show as a list'}</Button>
          {system && <Button onClick={() => void navigate(`/system/${system.id}`)}>Open files</Button>}
        </div>
      </header>
      {!whole ? <p className="map-wait" role="status">Loading…</p>
        : !whole.systems.length ? <p className="map-wait">There are no systems to show yet.</p>
        : asList ? <MapList systems={system ? [system] : whole.systems} />
        : system ? <FocusMap headed key={`${system.id} ${params.get('show') ?? ''}`} system={system} people={whole.people} show={params.get('show') ?? undefined} />
        : <Rings whole={whole} company={company} />}
    </div>
  )
}

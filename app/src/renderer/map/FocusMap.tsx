import { useMemo, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import type { CompanyPerson } from '../../shared/company/about'
import type { OpenSystem } from '../hooks/useEverySystem'
import { useMetrics } from '../hooks/useMetrics'
import { MapMetrics, metricsInWords, ON_MAP } from '../system/Metrics'
import { AgentShape, PlaybookShape, SubSystemShape, SystemShape } from '../ui/Shapes'
import { count } from '../utils/when'
import { boundsOf, layOutSystem, type MapNode } from './layout'
import MapCanvas from './MapCanvas'
import MapCard, { pageOf } from './MapCard'

const NAMES = 200
/** How much room one metric can need, with a name on two lines. */
const ROOM_FOR_ONE = 54
/** Half as wide as a sub-system is drawn, with and without metrics in it. */
const HALF = { plain: 90, metrics: 125 }

interface FocusMapProps {
  system: OpenSystem
  people: CompanyPerson[]
  /** Start zoomed in on this sub-system. */
  show?: string
  /** The file someone has open, to point out where it is. */
  openFile?: string
  /** The page's heading sits over the map, so leave room for it. */
  headed?: boolean
  /** Show nothing but this sub-system. */
  only?: string
}

/** One system as a tree that reads outward from the middle. Choosing a sub-system zooms in on it. */
export default function FocusMap({ system, people, show: startOn, openFile, headed, only }: FocusMapProps) {
  const navigate = useNavigate()
  const [show, setShow] = useState({ agents: true, playbooks: true, sops: true })
  const [closed, setClosed] = useState<string[]>([])
  const [selected, setSelected] = useState<string | null>(() => {
    if (startOn) return `u ${system.id} ${startOn}`
    const { playbooks, agents } = system.contents
    const playbook = playbooks.find(p => p.path === openFile)
    const agent = agents.find(a => a.path === openFile)
    return playbook ? `p ${system.id} ${playbook.id}` : agent ? `a ${system.id} ${agent.id}` : null
  })
  // The open file is only pointed out. Its card would cover the map before anyone asked for it.
  const [chosen, setChosen] = useState(!!startOn)
  const { read } = useMetrics([system])
  const metrics = useMemo(() => new Map(system.contents.subSystems.map(s => [s.id, read(system, s.id)?.metrics ?? []])), [system, read])
  const metricsOf = (n: MapNode) => metrics.get(n.id) ?? []
  const nodes = useMemo(() => {
    const tall = (id: string) => { const n = metrics.get(id)?.length ?? 0; return n ? 62 + Math.min(n, ON_MAP) * ROOM_FOR_ONE + (n > ON_MAP ? 18 : 0) : 0 }
    return layOutSystem(system, { show, closed, only, tall })
  }, [system, show, closed, only, metrics])
  const node = nodes.find(n => n.key === selected)
  const subs = system.contents.subSystems

  const inside = (key: string): MapNode[] => nodes.filter(n => n.key === key || n.parent === key || nodes.some(p => p.key === n.parent && p.parent === key))
  const zoomTo = useMemo(() => {
    if (only || !node || node.kind !== 'sub-system') return null
    const all = inside(node.key)
    const names = all.length > 1 ? NAMES : 0
    const xs = all.map(n => n.x)
    return {
      left: Math.min(...xs) - (node.side === 'left' ? names : 0) - 145, right: Math.max(...xs) + (node.side === 'right' ? names : 0) + 145,
      top: Math.min(...all.map(n => n.y)) - 90, bottom: Math.max(...all.map(n => n.y)) + 90,
    }
  }, [nodes, node, only]) // eslint-disable-line react-hooks/exhaustive-deps
  const bounds = useMemo(() => {
    const b = boundsOf(nodes, 40, NAMES)
    return only ? { ...b, left: 110 } : b
  }, [nodes, only])

  const howMany = (n: MapNode) => system.contents.playbooks.filter(p => p.subSystem === (n.id || null)).length
  const draw = (n: MapNode) => {
    switch (n.kind) {
      case 'system': return <span className="tree-system" style={{ borderColor: system.color, background: `color-mix(in srgb, ${system.color} 10%, white)` }}><SystemShape color={system.color} icon={system.icon} size={46} /><b>{n.name}</b></span>
      case 'sub-system': return (
        <span className={`tree-sub${metricsOf(n).length ? ' with-metrics' : ''}`} style={{ '--system': n.id ? system.color : undefined } as CSSProperties}>
          <span className="tree-sub-name"><SubSystemShape color={n.id ? system.color : undefined} size={26} /><span><b>{n.name}</b><small>{count(howMany(n), 'playbook')}</small></span></span>
          {metricsOf(n).length > 0 && <MapMetrics metrics={metricsOf(n)} />}
        </span>
      )
      case 'agent': return <><AgentShape state="idle" size={26} /><span className="map-name">{n.name}</span></>
      default: return <span className="tree-chip"><PlaybookShape runBy={n.kind === 'sop' ? 'person' : 'system'} size={9} />{n.name}</span>
    }
  }
  const half = (n: MapNode) => metricsOf(n).length ? HALF.metrics : HALF.plain
  const line = (from: MapNode, to: MapNode) => {
    const way = to.side === 'right' ? 1 : -1
    const start = from.x + way * (from.kind === 'system' ? 66 : from.kind === 'sub-system' ? half(from) : 13)
    const end = to.x - way * (to.kind === 'sub-system' ? half(to) : to.kind === 'agent' ? 13 : 0)
    const bend = (start + end) / 2
    return `M${start} ${from.y}C${bend} ${from.y} ${bend} ${to.y} ${end} ${to.y}`
  }
  const toggle = (what: keyof typeof show, name: string, shape: React.ReactNode) => (
    <button type="button" className="map-toggle" aria-pressed={show[what]} onClick={() => setShow(s => ({ ...s, [what]: !s[what] }))}>{shape}{name}</button>
  )
  const allClosed = closed.length >= subs.length

  return (
    <>
      <MapCanvas
        label={`Map of ${only ? nodes[0]?.name ?? system.name : system.name}`}
        room={only ? undefined : { top: headed ? 90 : 0, bottom: 70 }}
        color={() => system.color} nodes={nodes} bounds={bounds} zoomTo={zoomTo} selected={selected} draw={draw} line={line}
        describe={n => n.kind === 'sub-system' ? [n.name, 'sub-system', count(howMany(n), 'playbook'), ...metricsInWords(metricsOf(n))].filter(Boolean).join(', ') : `${n.name}, ${n.kind === 'sop' ? 'SOP' : n.kind}`}
        onSelect={n => { setChosen(true); setSelected(n?.key ?? null) }}
        onOpen={n => { const to = pageOf(n, system); if (to && n.kind !== 'system') void navigate(to) }}
        tools={
          <>
            {toggle('agents', 'Agents', <AgentShape state="idle" size={12} />)}
            {toggle('playbooks', 'Playbooks', <PlaybookShape runBy="system" size={9} />)}
            {toggle('sops', 'SOPs', <PlaybookShape runBy="person" size={9} />)}
            {!only && <button type="button" className="map-plain" onClick={() => { setSelected(null); setClosed(allClosed ? [] : subs.map(s => s.id)) }}>{allClosed ? 'Expand all' : 'Collapse all'}</button>}
          </>
        }
      />
      {node && chosen && !(only && node.kind === 'sub-system') && <MapCard node={node} system={system} people={people} focused onClose={() => setSelected(null)} />}
    </>
  )
}

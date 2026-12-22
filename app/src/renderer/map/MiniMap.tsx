import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import type { OpenSystem } from '../hooks/useEverySystem'
import { layOutCompany } from './layout'
import './map.css'

const SIZE = { company: 0.05, system: 0.055, 'sub-system': 0.024, agent: 0.014, playbook: 0.007, sop: 0.007 } as const

/** The company map as a small picture that opens the real one. */
export default function MiniMap({ systems }: { systems: OpenSystem[] }) {
  const { nodes, rings } = useMemo(() => layOutCompany('', systems), [systems])
  const byKey = new Map(nodes.map(n => [n.key, n]))
  const edge = rings.playbook * 1.05
  return (
    <Link className="mini-map" to="/map" aria-label="Open the company map">
      <svg viewBox={`${-edge} ${-edge} ${edge * 2} ${edge * 2}`} aria-hidden="true">
        {nodes.map(n => {
          const from = n.parent && byKey.get(n.parent)
          return from && <line key={n.key} x1={from.x} y1={from.y} x2={n.x} y2={n.y} vectorEffect="non-scaling-stroke" />
        })}
        {nodes.map(n => <circle key={n.key} className={`is-${n.kind}`} cx={n.x} cy={n.y} r={SIZE[n.kind] * edge} vectorEffect="non-scaling-stroke" style={n.kind === 'system' || n.kind === 'sub-system' ? { stroke: systems.find(s => s.id === n.systemId)?.color } : undefined} />)}
      </svg>
    </Link>
  )
}

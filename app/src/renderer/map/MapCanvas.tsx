import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { nextNode, type Bounds, type MapNode } from './layout'
import './map.css'

interface View { zoom: number; x: number; y: number }

interface MapCanvasProps {
  label: string
  nodes: MapNode[]
  /** Everything that should be in view when the map is fitted. */
  bounds: Bounds
  /** Move here instead, for example to one sub-system. */
  zoomTo?: Bounds | null
  selected: string | null
  onSelect: (node: MapNode | null) => void
  /** Open what's selected, with a double click or Enter on it. */
  onOpen: (node: MapNode) => void
  /** What a node looks like, and what it's called for someone who can't see it. */
  draw: (node: MapNode) => ReactNode
  describe: (node: MapNode) => string
  line: (from: MapNode, to: MapNode) => string
  /** The color of the system a node is in, for the lines and the small map. */
  color?: (node: MapNode) => string | undefined
  behind?: ReactNode
  /** Room to leave at the top and bottom when fitting, for what sits over the map. */
  room?: { top: number; bottom: number }
  /** Buttons that sit with the zoom ones. */
  tools?: ReactNode
}

const SMALLEST = 0.15
const LARGEST = 2.5
const between = (low: number, value: number, high: number) => Math.max(low, Math.min(value, high))

/** A map that can be dragged, zoomed, and walked through with the arrow keys. */
export default function MapCanvas({ label, nodes, bounds, zoomTo, selected, onSelect, onOpen, draw, describe, line, color, behind, room, tools }: MapCanvasProps) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 1000, height: 700 })
  const [view, setView] = useState<View>({ zoom: 1, x: 500, y: 350 })
  const [gliding, setGliding] = useState(false)
  const [at, setAt] = useState<string | null>(null)
  const [over, setOver] = useState<MapNode | null>(null)
  const drag = useRef<{ x: number; y: number; view: View; moved: boolean } | null>(null)

  const { top, bottom } = room ?? { top: 0, bottom: 0 }
  const viewFor = useCallback((b: Bounds, most: number): View => {
    const height = size.height - top - bottom
    const zoom = between(SMALLEST, Math.min(size.width / (b.right - b.left), height / (b.bottom - b.top)), most)
    return { zoom, x: size.width / 2 - ((b.left + b.right) / 2) * zoom, y: top + height / 2 - ((b.top + b.bottom) / 2) * zoom }
  }, [size, top, bottom])
  const fitted = useMemo(() => viewFor(bounds, 1), [viewFor, bounds.left, bounds.right, bounds.top, bounds.bottom]) // eslint-disable-line react-hooks/exhaustive-deps
  const target = useMemo(() => zoomTo ? viewFor(zoomTo, 1.4) : fitted, [viewFor, fitted, zoomTo?.left, zoomTo?.right, zoomTo?.top, zoomTo?.bottom]) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const measure = () => { if (box.current?.clientWidth) setSize({ width: box.current.clientWidth, height: box.current.clientHeight }) }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  const glide = useCallback((next: View | ((v: View) => View)) => { setGliding(true); setView(next) }, [])
  const first = useRef(true)
  useLayoutEffect(() => {
    if (first.current) setView(target)
    else glide(target)
  }, [target, glide])
  useEffect(() => { first.current = false }, [])

  const zoomBy = (by: number, x = size.width / 2, y = size.height / 2) => (v: View): View => {
    const zoom = between(SMALLEST, v.zoom * by, LARGEST)
    const real = zoom / v.zoom
    return { zoom, x: x - (x - v.x) * real, y: y - (y - v.y) * real }
  }
  const wheel = useRef<(e: WheelEvent) => void>(() => {})
  wheel.current = e => {
    e.preventDefault()
    const { left, top } = box.current!.getBoundingClientRect()
    setGliding(false)
    setView(zoomBy(Math.exp(-between(-60, e.deltaY, 60) * (e.ctrlKey ? 0.012 : 0.004)), e.clientX - left, e.clientY - top))
  }
  useEffect(() => {
    const el = box.current!
    // React can't stop the page from scrolling here, because it listens in a way that isn't allowed to.
    const onWheel = (e: WheelEvent) => wheel.current(e)
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    drag.current = { x: e.clientX, y: e.clientY, view, moved: false }
  }
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y]
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    if (!d.moved) { d.moved = true; box.current!.setPointerCapture?.(e.pointerId) }
    setGliding(false)
    setView({ ...d.view, x: d.view.x + dx, y: d.view.y + dy })
  }
  const onPointerUp = (e: PointerEvent) => {
    if (drag.current && !drag.current.moved && !(e.target as Element).closest('button')) onSelect(null)
    drag.current = null
  }

  const byKey = useMemo(() => new Map(nodes.map(n => [n.key, n])), [nodes])
  const current = (at && byKey.has(at) ? at : selected && byKey.has(selected) ? selected : nodes[0]?.key) ?? null

  const onKeyDown = (e: KeyboardEvent, node: MapNode) => {
    if (e.key === 'Escape') { onSelect(null); return }
    const next = nextNode(nodes, node.key, e.key)
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    if (next) [...box.current!.querySelectorAll<HTMLElement>('[data-key]')].find(el => el.dataset.key === next)?.focus({ preventScroll: true })
  }
  const onFocus = (node: MapNode) => {
    setAt(node.key)
    if (drag.current) return
    const [x, y] = [node.x * view.zoom + view.x, node.y * view.zoom + view.y]
    const edge = 70
    const [toX, toY] = [between(edge, x, size.width - edge), between(edge, y, size.height - edge)]
    if (toX !== x || toY !== y) glide(v => ({ ...v, x: v.x + toX - x, y: v.y + toY - y }))
  }

  const seen = {
    left: -view.x / view.zoom, top: -view.y / view.zoom, width: size.width / view.zoom, height: size.height / view.zoom,
  }
  const whole = { width: bounds.right - bounds.left, height: bounds.bottom - bounds.top }

  return (
    <div
      ref={box} className="map" role="group" aria-label={label}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { drag.current = null }}
      onScroll={e => { e.currentTarget.scrollTo?.(0, 0) }}
    >
      <div className={`map-world${gliding ? ' gliding' : ''}${view.zoom < 0.5 ? ' far' : ''}`} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
        <svg className="map-lines" aria-hidden="true">
          {behind}
          {nodes.map(n => {
            const from = n.parent && byKey.get(n.parent)
            return from && <path key={n.key} className={`map-line to-${n.kind}`} d={line(from, n)} />
          })}
        </svg>
        {nodes.map(n => (
          <button
            key={n.key} type="button" data-key={n.key} className={`map-node is-${n.kind} on-${n.side}${n.key === selected ? ' selected' : ''}`}
            style={{ left: n.x, top: n.y }} tabIndex={n.key === current ? 0 : -1} aria-label={describe(n)} aria-pressed={n.key === selected}
            onPointerEnter={() => setOver(n)} onPointerLeave={() => setOver(null)}
            onClick={() => n.key === selected && at === n.key ? onOpen(n) : onSelect(n)} onFocus={() => onFocus(n)} onKeyDown={e => onKeyDown(e, n)}
          >
            {draw(n)}
          </button>
        ))}
      </div>
      {over && over.key !== selected && !drag.current?.moved && (
        <div className="map-tip" aria-hidden="true" style={{ left: between(110, over.x * view.zoom + view.x, size.width - 110), top: over.y * view.zoom + view.y }}>
          <b>{over.name}</b><small>{describe(over).slice(over.name.length + 2)}</small>
        </div>
      )}
      <div className="map-tools" onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()}>
        {tools}
        <span className="map-zoom">
          <button type="button" aria-label="Zoom out" onClick={() => glide(zoomBy(1 / 1.3))}>−</button>
          <span aria-live="polite">{Math.round(view.zoom * 100)}%</span>
          <button type="button" aria-label="Zoom in" onClick={() => glide(zoomBy(1.3))}>+</button>
          <button type="button" onClick={() => glide(fitted)}>Fit</button>
        </span>
      </div>
      {view.zoom > fitted.zoom * 1.25 && (
        <svg
          className="map-mini" aria-hidden="true" viewBox={`${bounds.left} ${bounds.top} ${whole.width} ${whole.height}`}
          onPointerDown={e => {
            e.stopPropagation()
            const r = e.currentTarget.getBoundingClientRect()
            // The drawing keeps its shape, so it can be smaller than the box around it.
            const scale = Math.min(r.width / whole.width, r.height / whole.height)
            const x = (e.clientX - r.left - r.width / 2) / scale + bounds.left + whole.width / 2
            const y = (e.clientY - r.top - r.height / 2) / scale + bounds.top + whole.height / 2
            glide(v => ({ ...v, x: size.width / 2 - x * v.zoom, y: size.height / 2 - y * v.zoom }))
          }}
        >
          {nodes.map(n => <circle key={n.key} className={`is-${n.kind}`} cx={n.x} cy={n.y} r={(n.kind === 'system' || n.kind === 'company' ? 0.03 : n.kind === 'sub-system' ? 0.02 : 0.008) * whole.width} style={n.kind === 'system' || n.kind === 'sub-system' ? { fill: color?.(n) } : undefined} />)}
          <rect x={seen.left} y={seen.top} width={seen.width} height={seen.height} vectorEffect="non-scaling-stroke" />
        </svg>
      )}
    </div>
  )
}

import { iconMap } from '../components/SystemIcons'
import mark from '../assets/logos/amp-mark-color.png'
import './ui.css'

/**
 * The shape language: shape says what a thing is, and color says which system it belongs to.
 * How something is doing is only ever said by the health badge, beside the number it's about.
 * Every shape takes a `label` for screen readers; leave it out when the name sits right beside it.
 */
interface ShapeProps { size?: number; label?: string }

const named = (label?: string) => (label ? { role: 'img', 'aria-label': label, title: label } : { 'aria-hidden': true })

/** The company: a rounded square, always the center. */
export const CompanyShape = ({ size = 34, label }: ShapeProps) => (
  <span className="shape shape-company" style={{ width: size, height: size, borderRadius: size * 0.32 }} {...named(label)}>
    <img src={mark} alt="" style={{ width: size * 0.6 }} />
  </span>
)

/** Below this a circle leaves its icon too small to read, so the icon stands alone. */
const ROOM_FOR_CIRCLE = 18

/** A system: its icon in a circle, both in its own color. */
export const SystemShape = ({ size = 34, label, color, icon }: ShapeProps & { color: string; icon: string }) => {
  const Icon = iconMap[icon] ?? iconMap.layers
  if (size < ROOM_FOR_CIRCLE) return <span className="shape shape-system-icon" style={{ width: size, height: size, color }} {...named(label)}><Icon size={size} /></span>
  return (
    <span
      className="shape shape-system"
      style={{ width: size, height: size, color, borderColor: color, borderWidth: Math.max(1.5, size * 0.05), background: `color-mix(in srgb, ${color} 14%, white)` }}
      {...named(label)}
    >
      <Icon size={size * 0.56} />
    </span>
  )
}

export type Health = 'on-track' | 'watch' | 'at-risk' | 'off-track' | 'none'
export const HEALTH_LABEL: Record<Health, string> = {
  'on-track': 'On track', watch: 'Close to target', 'at-risk': 'At risk', 'off-track': 'Off track', none: 'No metrics yet',
}

/** A sub-system: a ring in its system's color. Grey when it isn't about any one system. */
export const SubSystemShape = ({ size = 30, label, color = '#8A8A8A' }: ShapeProps & { color?: string }) => (
  <span className="shape shape-ring" style={{ width: size, height: size, borderColor: color, borderWidth: Math.max(2, size * 0.11) }} {...named(label)} />
)

/** Health: a different shape for each state, so it never depends on color alone. */
export const HealthShape = ({ health, size = 16 }: { health: Health; size?: number }) => (
  <span
    className={`shape shape-health health-${health}`}
    style={{ width: size, height: size, fontSize: size * 0.6 }}
    {...named(HEALTH_LABEL[health])}
  >
    {health === 'on-track' && '✓'}
  </span>
)

export type AgentState = 'running' | 'idle' | 'failed'
const AGENT_LABEL: Record<AgentState, string> = { running: 'Running', idle: 'Idle', failed: 'Last run failed' }

/** An agent employee: a hexagon. Solid is running, pale is idle, a red edge means the last run failed. */
export const AgentShape = ({ state, size = 26 }: { state: AgentState; size?: number }) => (
  <span className={`shape shape-agent agent-${state}`} style={{ width: size, height: size }} {...named(`Agent, ${AGENT_LABEL[state]}`)} />
)

/** A person (their initial) or a team (how many people). */
export const PersonShape = ({ size = 28, name, team }: { size?: number; name: string; team?: number }) => (
  <span className={`shape shape-person${team ? ' team' : ''}`} style={{ width: size, height: size, fontSize: size * 0.42 }} {...named(name)}>
    {team ?? (name.trim().charAt(0).toUpperCase() || '?')}
  </span>
)

/** A playbook: filled when the system runs it, outlined when a person does (an SOP). */
export const PlaybookShape = ({ runBy, size = 10 }: { runBy: 'system' | 'person'; size?: number }) => (
  <span
    className={`shape shape-playbook run-by-${runBy}`}
    style={{ width: size, height: size }}
    {...named(runBy === 'system' ? 'Playbook' : 'SOP, run by a person')}
  />
)

/** Work in flight: a diamond. Red means it has stalled. */
export const WorkShape = ({ stalled = false, size = 16 }: { stalled?: boolean; size?: number }) => (
  <span className={`shape shape-work${stalled ? ' stalled' : ''}`} style={{ width: size, height: size }} {...named(stalled ? 'Stalled work' : 'Work in flight')} />
)

export type LineKind = 'part-of' | 'hand-off' | 'runs'
const LINE_LABEL: Record<LineKind, string> = { 'part-of': 'Part of', 'hand-off': 'Hands off to', runs: 'Runs or owns' }

/** How two things relate: solid is part of, dashed is a hand-off, dotted is runs or owns. */
export const LineShape = ({ kind, length = 60 }: { kind: LineKind; length?: number }) => (
  <span className={`shape-line line-${kind}`} style={{ width: length }} {...named(LINE_LABEL[kind])} />
)

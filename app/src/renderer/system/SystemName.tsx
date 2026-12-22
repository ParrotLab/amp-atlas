import { iconMap } from '../components/SystemIcons'
import type { SystemConfig } from '../utils/systemStore'

/** The system's icon and name, at the top of its files. */
export default function SystemName({ system }: { system: SystemConfig }) {
  const Icon = iconMap[system.icon]
  return <div className="system-name">{Icon && <Icon size={18} />}<h1>{system.name}</h1></div>
}

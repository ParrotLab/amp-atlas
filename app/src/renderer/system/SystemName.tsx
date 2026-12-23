import { SystemShape } from '../ui/Shapes'
import { primaryColor } from '../utils/appearance'
import type { SystemConfig } from '../utils/systemStore'

/** The system's icon and name, at the top of its files. */
export default function SystemName({ system }: { system: SystemConfig }) {
  return <div className="system-name"><SystemShape color={primaryColor(system.gradient)} icon={system.icon} size={24} /><h1>{system.name}</h1></div>
}

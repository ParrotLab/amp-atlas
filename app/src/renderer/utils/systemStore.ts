interface SystemConfig {
  id: string
  name: string
  folderPath: string
  icon: string
  gradient: string
  /** The system's id in the company's settings. Set on systems Atlas added because of them. */
  company?: string
}

const STORAGE_KEY = 'amp-atlas-systems-v2'
const LEGACY_STORAGE_KEY = 'amp-up-systems-v2'   // pre-rename key; migrated once on first read

// No seeded systems — every user (including dev) starts blank and adds their own.
const defaultSystems: SystemConfig[] = []

export function getSystems(): SystemConfig[] {
  try {
    let stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) {
      // One-time migration from the old "amp-up" key so existing setups survive the rename.
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY)
      if (legacy) {
        localStorage.setItem(STORAGE_KEY, legacy)
        localStorage.removeItem(LEGACY_STORAGE_KEY)
        stored = legacy
      }
    }
    if (stored) return JSON.parse(stored)
  } catch {
    // ignore parse errors
  }
  return defaultSystems
}

export const SYSTEMS_CHANGED_EVENT = 'amp:systems-changed'

export function saveSystems(systems: SystemConfig[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(systems))
  // Notify every mounted view (sidebar, dashboard) to re-read without a route change.
  window.dispatchEvent(new Event(SYSTEMS_CHANGED_EVENT))
}

export function updateSystemFolder(systemId: string, folderPath: string): SystemConfig[] {
  const systems = getSystems()
  const updated = systems.map(s => s.id === systemId ? { ...s, folderPath } : s)
  saveSystems(updated)
  return updated
}

export function getSystem(systemId: string): SystemConfig | undefined {
  return getSystems().find(s => s.id === systemId)
}

export function addSystem(name: string, icon: string, gradient: string): SystemConfig[] {
  const systems = getSystems()
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  systems.push({ id, name, folderPath: '', icon, gradient })
  saveSystems(systems)
  return systems
}

export function removeSystem(systemId: string): SystemConfig[] {
  const systems = getSystems().filter(s => s.id !== systemId)
  saveSystems(systems)
  return systems
}

export function updateSystem(systemId: string, updates: Partial<SystemConfig>): SystemConfig[] {
  const systems = getSystems().map(s => s.id === systemId ? { ...s, ...updates } : s)
  saveSystems(systems)
  return systems
}

/**
 * Bring the list in line with the company's settings. Systems the person added themselves stay as
 * they are. Each ready system is added once, under the folder it was found in.
 */
export function applyCompanySystems(ready: { id: string; name: string; color: string; icon: string; folder: string }[], allowed: string[]): void {
  const before = getSystems()
  const systems = before.filter(s => !s.company || allowed.includes(s.company)).map(s => ({ ...s }))
  for (const { id, name, color, icon, folder } of ready) {
    const look = { icon, gradient: `linear-gradient(135deg, ${color}, ${color})` }
    const known = systems.find(s => s.company === id) ?? systems.find(s => s.folderPath === folder)
    if (known) {
      // Only systems Atlas added follow the company's name and look. People keep what they chose.
      if (known.company) Object.assign(known, { name, folderPath: folder, ...look })
      continue
    }
    let free = id
    for (let n = 2; systems.some(s => s.id === free); n++) free = `${id}-${n}`
    systems.push({ id: free, name, folderPath: folder, ...look, company: id })
  }
  if (JSON.stringify(systems) !== JSON.stringify(before)) saveSystems(systems)
}

export type { SystemConfig }

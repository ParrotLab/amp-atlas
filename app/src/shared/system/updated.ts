/** “last-updated”, written the way the team's files already do: 2026-10-28 (Casey). */
export function readUpdated(value: unknown): { date: string; by: string | null } | null {
  const match = /^(\d{4}-\d{2}-\d{2})(?:\s*\(([^)]+)\))?/.exec(typeof value === 'string' ? value.trim() : '')
  return match ? { date: match[1], by: match[2]?.trim() ?? null } : null
}

/** Today and who made the change, the way “last-updated” is written. */
export function updatedToday(by: string, now = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const name = by.trim().split(/\s+/)[0]
  return name ? `${today} (${name})` : today
}

/** Mark properties as changed today. Files without the property are left alone. */
export function stampUpdated(data: Record<string, unknown>, by: string, now = new Date()): Record<string, unknown> {
  if (!('last-updated' in data)) return data
  const value = updatedToday(by, now)
  return data['last-updated'] === value ? data : { ...data, 'last-updated': value }
}

/** Human-facing file name: hide the `.md` extension (it stays on disk + in paths/breadcrumbs). */
export function displayName(fileName: string): string {
  return fileName.replace(/\.md$/i, '')
}

/**
 * A file or folder's name as a person would write it: “good-issue-standard.md” becomes “Good issue
 * standard”. Names someone already wrote their own way, such as README, stay as they are.
 */
export function friendlyFileName(fileName: string): string {
  const name = displayName(fileName)
  if (/[A-Z\s]/.test(name)) return name
  const [, date = '', rest] = /^(\d{4}-\d{2}-\d{2})?[-_]?(.*)$/.exec(name)!
  const dot = rest.lastIndexOf('.')
  const [stem, ending] = dot > 0 ? [rest.slice(0, dot), rest.slice(dot)] : [rest, '']
  const words = stem.replace(/(?!^)[-_]+/g, ' ').trim()
  return [date, words && words.charAt(0).toUpperCase() + words.slice(1) + ending].filter(Boolean).join(' ') || name
}

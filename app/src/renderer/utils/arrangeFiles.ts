import type { SystemContents } from '../system/useSystemContents'
import { agentSubSystem } from './describeFile'
import type { FileListSetting } from './fileListSetting'
import { displayName, friendlyFileName } from './naming'

/** One row in the file list. */
export interface FileRow {
  /** Unique in the list, and the same after a refresh. */
  id: string
  label: string
  kind: 'folder' | 'playbook' | 'file'
  /** The real file or folder this row stands for. Rows made up for grouping have none. */
  path?: string
  /** The file that opens. */
  opens?: string
  children?: FileRow[]
}

export interface FileSection {
  id: string
  label: string
  /** The real folder new files go to, or things are dropped in. '' is the system's own folder. */
  folder?: string
  add?: 'playbook' | 'project' | 'sub-system' | 'file'
  rows: FileRow[]
  /** Playbooks inside, or rows. */
  count: number
  startsClosed?: boolean
}

interface Folder { path: string; folders: Map<string, Folder>; files: string[] }

const SKILLS = '.claude/skills'
const AGENTS = '.claude/agents'
const compare = (a: FileRow, b: FileRow): number => a.label.localeCompare(b.label, undefined, { sensitivity: 'base', numeric: true })
const parentOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')))
const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1)

function toTree({ files, folders }: Pick<SystemContents, 'files' | 'folders'>): (path: string) => Folder {
  const all = new Map<string, Folder>([['', { path: '', folders: new Map(), files: [] }]])
  const folderAt = (path: string): Folder => {
    let folder = all.get(path)
    if (!folder) {
      all.set(path, folder = { path, folders: new Map(), files: [] })
      folderAt(parentOf(path)).folders.set(nameOf(path), folder)
    }
    return folder
  }
  for (const path of folders) if (!/(^|\/)\.(?!claude(\/|$))/.test(path) && !path.startsWith('.claude/worktrees')) folderAt(path)
  for (const path of files) folderAt(parentOf(path)).files.push(path)
  return path => all.get(path) ?? { path, folders: new Map(), files: [] }
}

/** Put a system's files in the order the person chose. Every file shows up exactly once. */
export function arrangeFiles(contents: SystemContents, { arrangement, friendlyNames, showExtensions }: FileListSetting): FileSection[] {
  const { system } = contents
  const at = toTree(contents)
  const friendly = friendlyNames && arrangement !== 'folders'
  const agentNames = new Map(system.agents.map(a => [a.path, a.name]))
  const subSystemNames = new Map(system.subSystems.map(s => [s.id, s.name]))

  const fileRow = (path: string): FileRow => {
    const name = nameOf(path)
    const ending = showExtensions ? /\.md$/i.exec(name)?.[0] ?? '' : ''
    return { id: path, label: (friendly ? agentNames.get(path) ?? friendlyFileName(name) : displayName(name)) + ending, kind: 'file', path, opens: path }
  }
  const folderRow = (folder: Folder): FileRow => {
    const name = nameOf(folder.path)
    return { id: folder.path, label: friendly ? subSystemNames.get(name) ?? friendlyFileName(name) : name, kind: 'folder', path: folder.path, children: rowsIn(folder) }
  }
  const rowsIn = (folder: Folder, skip: (name: string) => boolean = () => false): FileRow[] => [
    ...[...folder.folders].filter(([name]) => !skip(name)).map(([, f]) => folderRow(f)).sort(compare),
    ...folder.files.filter(f => !skip(nameOf(f))).map(fileRow).sort(compare),
  ]

  if (arrangement === 'folders') {
    const rows = rowsIn(at(''))
    return [{ id: 'all', label: '', folder: '', rows, count: rows.length }]
  }

  const playbooks = new Map(system.playbooks.map(p => [p.id, p]))
  /** A playbook is a folder, but it opens like a file. Its other files are inside it. */
  const playbookRow = (folder: Folder): FileRow => {
    const id = nameOf(folder.path)
    const opens = `${folder.path}/SKILL.md`
    const others = rowsIn(folder, name => name === 'SKILL.md')
    return { id: folder.path, label: friendly ? playbooks.get(id)?.name ?? friendlyFileName(id) : id, kind: 'playbook', path: folder.path, opens, children: others.length ? others : undefined }
  }
  const skills = at(SKILLS)
  const isPlaybook = (folder: Folder): boolean => folder.files.includes(`${folder.path}/SKILL.md`)
  const playbookFolders = [...skills.folders.values()].filter(isPlaybook)
  const playbookRows = (subSystem: string | null): FileRow[] =>
    playbookFolders.filter(f => (playbooks.get(nameOf(f.path))?.subSystem ?? null) === subSystem).map(playbookRow).sort(compare)
  const looseSkills = [
    ...[...skills.folders.values()].filter(f => !isPlaybook(f)).map(folderRow), ...skills.files.map(fileRow),
  ]

  const group = (id: string, label: string, rows: FileRow[], path?: string): FileRow[] =>
    rows.length ? [{ id, label, kind: 'folder', path, children: rows }] : []
  const section = (id: string, label: string, rows: FileRow[], more: Partial<FileSection> = {}): FileSection => ({ id, label, rows, count: rows.length, ...more })

  const root = at('')
  const isInstruction = (path: string): boolean => /\.md$/i.test(path)
  const claude = at('.claude')
  const others = [
    ...rowsIn(root, name => ['.claude', 'readmes', 'reference', 'work'].includes(name) || (!root.folders.has(name) && isInstruction(name))),
    ...group('.claude', '.claude', rowsIn(claude, name => name === 'skills' || name === 'agents'), '.claude'),
  ]
  const otherFiles = others.length ? [section('other', 'Other files', others, { folder: '', startsClosed: true })] : []
  const instructions = root.files.filter(isInstruction).map(fileRow).sort(compare)

  if (arrangement === 'sections') {
    return [
      section('instructions', 'Instructions', instructions, { folder: '' }),
      section('playbooks', 'Playbooks', [
        ...system.subSystems.flatMap(s => group(`playbooks:${s.id}`, s.name, playbookRows(s.id))).sort(compare),
        ...(system.subSystems.length ? group('playbooks:', 'No sub-system', playbookRows(null)) : playbookRows(null)),
        ...looseSkills,
      ], { folder: SKILLS, add: 'playbook', count: playbookFolders.length }),
      section('agents', 'Agents', rowsIn(at(AGENTS)), { folder: AGENTS }),
      section('readmes', 'Readmes', rowsIn(at('readmes')), { folder: 'readmes', add: 'file' }),
      section('reference', 'Reference', rowsIn(at('reference')), { folder: 'reference', add: 'sub-system' }),
      section('work', 'Work', rowsIn(at('work')), { folder: 'work', add: 'project' }),
      ...otherFiles,
    ]
  }

  // By sub-system: each file belongs to the sub-system it's for, or to the system as a whole.
  const agents = at(AGENTS)
  const agentRows = (subSystem: string | null): FileRow[] => agents.files.filter(path => {
    const agent = system.agents.find(a => a.path === path)
    return (agent ? agentSubSystem(agent, system) : null) === subSystem
  }).map(fileRow).sort(compare)
  const ids = new Set(system.subSystems.map(s => s.id))
  const readmes = new Map(system.subSystems.flatMap(s => s.readme ? [[s.readme, s.id] as const] : []))
  const inside = (top: string, id: string): FileRow[] => rowsIn(at(`${top}/${id}`))

  return [
    section('system', 'System', [
      ...instructions,
      ...rowsIn(at('readmes'), name => readmes.has(`readmes/${name}`)),
      ...group('system:agents', 'Agents', [...[...agents.folders.values()].map(folderRow), ...agentRows(null)], AGENTS),
      ...group('system:playbooks', 'Playbooks', [...playbookRows(null), ...looseSkills], SKILLS),
      ...group('system:work', 'Work', rowsIn(at('work'), name => ids.has(name)), 'work'),
    ], { folder: '' }),
    section('sub-systems', 'Sub-systems', system.subSystems.map((s): FileRow => ({
      id: `sub:${s.id}`, label: s.name, kind: 'folder',
      children: [
        ...(s.readme && contents.files.includes(s.readme) ? [{ ...fileRow(s.readme), label: showExtensions ? 'README.md' : 'README' }] : []),
        ...group(`sub:${s.id}:agents`, 'Agents', agentRows(s.id)),
        ...group(`sub:${s.id}:playbooks`, 'Playbooks', playbookRows(s.id)),
        ...group(`sub:${s.id}:reference`, 'Reference', inside('reference', s.id), `reference/${s.id}`),
        ...group(`sub:${s.id}:work`, 'Work', inside('work', s.id), `work/${s.id}`),
      ],
    })).sort(compare), { add: 'sub-system' }),
    section('reference', 'Shared reference', rowsIn(at('reference'), name => ids.has(name)), { folder: 'reference', add: 'file' }),
    ...otherFiles,
  ]
}

/** The ids of everything that has to be open for a file to show. Null when the file isn't listed. */
export function pathToFile(sections: FileSection[], file: string): string[] | null {
  const look = (rows: FileRow[]): string[] | null => {
    for (const row of rows) {
      if (row.opens === file) return []
      const below = row.children && look(row.children)
      if (below) return [row.id, ...below]
    }
    return null
  }
  for (const section of sections) {
    const found = look(section.rows)
    if (found) return [section.id, ...found]
  }
  return null
}

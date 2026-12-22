import { useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent } from 'react'
import TreeContextMenu, { type ContextTarget } from '../components/TreeContextMenu'
import { BookIcon, ChevronRightIcon, DocIcon, FolderIcon, FolderPlusIcon, PlusIcon, SearchIcon } from '../components/SystemIcons'
import { arrangeFiles, type FileRow, type FileSection, pathToFile } from '../utils/arrangeFiles'
import { useFileListSetting } from '../utils/fileListSetting'
import type { NewItemKind } from '../utils/newItem'
import AddMenu from './AddMenu'
import ArrangeFiles, { arrangementName } from './ArrangeFiles'
import type { SystemContents } from './useSystemContents'
import '../components/FileTree.css'
import './FileList.css'

interface FileListProps {
  rootPath: string
  contents: SystemContents | null
  selectedFile?: string
  /** Changed and new files in this draft, by path inside the system. */
  modified: Set<string>
  added: Set<string>
  canEdit: boolean
  onOpen: (absPath: string) => void
  onSearch: () => void
  onNeedDraft: () => void
  /** Works on the Live Version too, because it can start a draft of its own. */
  onNewItem: (kind: NewItemKind) => void
  onNewSubSystem: () => void
  onNewFile: (parentAbs?: string) => void
  onNewFolder: (parentAbs?: string) => void
  onRename: (absPath: string, isDir: boolean) => void
  onMove: (fromAbs: string, toFolderAbs: string) => void
  onDelete: (absPath: string, isDir: boolean) => void
}

const ADD_LABEL = { playbook: 'New playbook', project: 'New project', 'sub-system': 'New sub-system', file: 'New file' }
const parentOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')))

/** A system's files, arranged the way each person likes. */
export default function FileList(p: FileListProps) {
  const { rootPath, contents, canEdit } = p
  const setting = useFileListSetting()
  const sections = useMemo(() => contents ? arrangeFiles(contents, setting) : [], [contents, setting])

  // Only what the person opened or closed is remembered. Everything else starts the usual way.
  const [toggled, setToggled] = useState<Record<string, boolean>>({})
  const [menu, setMenu] = useState<{ x: number; y: number; target: ContextTarget } | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [dropOn, setDropOn] = useState<string | null>(null)
  const openLater = useRef<{ id: string; timer: ReturnType<typeof setTimeout> } | null>(null)
  const selectedRow = useRef<HTMLDivElement>(null)

  const inSystem = (abs?: string) => abs?.startsWith(rootPath + '/') ? abs.slice(rootPath.length + 1) : undefined
  const absOf = (path: string) => path ? `${rootPath}/${path}` : rootPath
  const selected = inSystem(p.selectedFile)

  // Show the open file once, when it opens or the arrangement changes, so closing a folder sticks.
  const shown = useRef('')
  useEffect(() => {
    const now = `${setting.arrangement} ${selected}`
    if (!selected || !contents || shown.current === now) return
    const open = pathToFile(sections, selected)
    if (!open) return
    shown.current = now
    setToggled(t => ({ ...t, ...Object.fromEntries(open.map(id => [id, true])) }))
    const timer = setTimeout(() => selectedRow.current?.scrollIntoView({ block: 'nearest' }), 80)
    return () => clearTimeout(timer)
  }, [sections, contents, selected, setting.arrangement])

  const isOpen = (id: string, normally: boolean) => toggled[id] ?? normally
  const toggle = (id: string, normally = false) => setToggled(t => ({ ...t, [id]: !(t[id] ?? normally) }))

  // Dragging: a file or folder can be dropped on any real folder that isn't itself or where it already is.
  const canDrop = (folder: string | undefined): folder is string =>
    folder !== undefined && dragging !== null && folder !== dragging && !folder.startsWith(dragging + '/') && folder !== parentOf(dragging)
  const stopWaiting = () => { if (openLater.current) clearTimeout(openLater.current.timer); openLater.current = null }
  const endDrag = () => { stopWaiting(); setDragging(null); setDropOn(null) }
  useEffect(() => stopWaiting, [])
  const dropProps = (id: string, folder: string | undefined, opensWhenHeld: boolean) => ({
    onDragOver: (e: DragEvent) => {
      if (!canDrop(folder)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      setDropOn(id)
      if (!opensWhenHeld || openLater.current?.id === id) return
      stopWaiting()
      openLater.current = { id, timer: setTimeout(() => setToggled(t => ({ ...t, [id]: true })), 900) }
    },
    onDragLeave: () => { if (dropOn === id) setDropOn(null); if (openLater.current?.id === id) stopWaiting() },
    onDrop: (e: DragEvent) => {
      if (!canDrop(folder)) return
      e.preventDefault()
      const from = absOf(dragging!)
      endDrag()
      p.onMove(from, absOf(folder))
    },
  })

  const openMenu = (e: MouseEvent, row: FileRow) => {
    e.preventDefault()
    if (row.path) setMenu({ x: e.clientX, y: e.clientY, target: { path: absOf(row.path), isDirectory: row.kind !== 'file', relPath: row.path } })
  }

  /** Changed files inside a row, wherever they really are. */
  const changesIn = (row: FileRow): number => {
    if (row.kind === 'file') return p.modified.has(row.path!) || p.added.has(row.path!) ? 1 : 0
    if (row.path && row.kind === 'playbook') return [...p.modified, ...p.added].filter(f => f.startsWith(row.path + '/')).length
    return (row.children ?? []).reduce((n, child) => n + changesIn(child), 0)
  }

  const renderRow = (row: FileRow, depth: number) => {
    const open = isOpen(row.id, false)
    const changes = changesIn(row)
    const opens = row.opens
    const main = row.kind === 'playbook' ? opens! : row.path ?? ''
    const state = row.kind === 'folder' ? '' : p.modified.has(main) ? 'git-modified' : p.added.has(main) ? 'git-new' : ''
    const press = () => { if (opens) p.onOpen(absOf(opens)); else toggle(row.id) }
    const isSelected = !!opens && opens === selected
    const Icon = row.kind === 'folder' ? FolderIcon : row.kind === 'playbook' ? BookIcon : DocIcon
    return (
      <div key={row.id} className={dropOn === row.id ? 'tree-node drop-region' : 'tree-node'}>
        <div
          ref={isSelected ? selectedRow : undefined}
          className={['tree-item', 'file-row', isSelected && 'active', state, dragging !== null && dragging === row.path && 'dragging'].filter(Boolean).join(' ')}
          style={{ paddingLeft: 12 + depth * 14 }}
          title={row.path}
          onClick={e => { if (e.target === e.currentTarget) press() }}
          onContextMenu={e => openMenu(e, row)}
          draggable={canEdit && !!row.path}
          onDragStart={e => { if (!row.path) return; e.dataTransfer.setData('text/plain', row.path); e.dataTransfer.effectAllowed = 'move'; setDragging(row.path) }}
          onDragEnd={endDrag}
          {...dropProps(row.id, row.kind === 'folder' ? row.path : undefined, true)}
        >
          {row.children && opens
            ? <button className={`file-row-chevron ${open ? 'open' : ''}`} aria-label={`${open ? 'Hide' : 'Show'} files in ${row.label}`} aria-expanded={open} onClick={() => toggle(row.id)}><ChevronRightIcon size={13} /></button>
            : <span className={`file-row-chevron ${open ? 'open' : ''}`}>{row.children && <ChevronRightIcon size={13} />}</span>}
          <button
            className="file-row-name"
            aria-expanded={opens ? undefined : open}
            aria-current={isSelected || undefined}
            onClick={press}
          >
            <Icon size={15} />
            <span className="tree-item-name">{row.label}</span>
          </button>
          {row.kind === 'folder' && changes === 0 && !!row.children?.length && <span className="file-row-count">{row.children.length}</span>}
          {row.kind !== 'file' && changes > 0 && <span className="tree-item-change-count" title="Changed in this draft">{changes}</span>}
          {row.kind === 'file' && state && <span className={`tree-item-git-dot ${state === 'git-new' ? 'new' : 'modified'}`} />}
        </div>
        {open && row.children?.map(child => renderRow(child, depth + 1))}
        {open && row.children?.length === 0 && <div className="tree-empty" style={{ paddingLeft: 48 + depth * 14 }}>Nothing here yet</div>}
      </div>
    )
  }

  const ifDraft = (run: () => void) => () => { if (canEdit) run(); else p.onNeedDraft() }
  const addTo = ({ add, folder }: FileSection) =>
    add === 'playbook' || add === 'project' ? () => p.onNewItem(add)
      : ifDraft(() => add === 'file' ? p.onNewFile(absOf(folder ?? '')) : p.onNewSubSystem())
  const canAdd = ({ add }: FileSection) => canEdit || add === 'playbook' || add === 'project'

  const renderSection = (section: FileSection) => {
    if (!section.label) return <div key={section.id}>{section.rows.map(row => renderRow(row, 0))}</div>
    const normally = !section.startsClosed
    const open = isOpen(section.id, normally)
    return (
      <div key={section.id} className={`tree-section${dropOn === section.id ? ' drop-region' : ''}`}>
        <div className="tree-section-header file-section" {...dropProps(section.id, section.folder, false)}>
          <button className="file-section-name" aria-expanded={open} onClick={() => toggle(section.id, normally)}>
            <span className={`file-row-chevron ${open ? 'open' : ''}`}><ChevronRightIcon size={13} /></span>
            <span className="tree-section-label">{section.label}</span>
          </button>
          <span className="file-row-count">{section.count || ''}</span>
          {section.add
            ? <button className={`tree-section-add ${canAdd(section) ? '' : 'disabled'}`} title={canAdd(section) ? ADD_LABEL[section.add] : 'Switch to a draft first'} aria-label={`${ADD_LABEL[section.add]} in ${section.label}`} aria-disabled={!canAdd(section)} onClick={addTo(section)}><PlusIcon size={14} /></button>
            : <span className="file-section-space" />}
        </div>
        {open && (section.rows.length ? section.rows.map(row => renderRow(row, 0)) : <div className="tree-empty">Nothing here yet</div>)}
      </div>
    )
  }

  const folderOf = (t: ContextTarget) => t.isDirectory ? t.path : parentOf(t.path)
  return (
    <>
      <div className="file-tree-toolbar">
        <button className="tree-tool-btn" title="Search files  ⌘K" aria-label="Search files" onClick={p.onSearch}><SearchIcon size={17} /></button>
        <span className="file-list-arrangement">{arrangementName(setting.arrangement)}</span>
        <ArrangeFiles />
        <AddMenu onNewItem={p.onNewItem} onNewFile={ifDraft(() => p.onNewFile())} />
        <button className={`tree-tool-btn ${canEdit ? '' : 'disabled'}`} title={canEdit ? 'New folder' : 'Switch to a draft to add folders'} aria-label="New folder" aria-disabled={!canEdit} onClick={ifDraft(() => p.onNewFolder())}><FolderPlusIcon size={17} /></button>
      </div>
      <nav className="file-tree" aria-label="Files">{sections.map(renderSection)}</nav>
      {menu && (
        <TreeContextMenu
          x={menu.x} y={menu.y} target={menu.target} canEdit={canEdit}
          onNewFile={t => p.onNewFile(folderOf(t))}
          onNewFolder={t => p.onNewFolder(folderOf(t))}
          onRename={t => p.onRename(t.path, t.isDirectory)}
          onMove={t => p.onMove(t.path, '')}
          onCopyPath={t => { void navigator.clipboard.writeText(t.relPath) }}
          onDelete={t => p.onDelete(t.path, t.isDirectory)}
          onClose={() => setMenu(null)}
        />
      )}
    </>
  )
}

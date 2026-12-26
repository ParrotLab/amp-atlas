import { useEffect, useState } from 'react'
import type { System } from '../../shared/system/readSystem'
import { CompressIcon, ExpandIcon, PanelIcon } from '../components/SystemIcons'
import { PropertyChip } from '../ui/Pill'
import { AgentShape, PlaybookShape } from '../ui/Shapes'
import { useEditorSetting } from '../utils/editorSetting'
import { describeFile } from '../utils/describeFile'
import { displayName } from '../utils/naming'
import { readChips } from '../utils/properties'
import type { PlanKind } from './PlanRows'
import PropertiesCard from './PropertiesCard'
import './DocumentHeader.css'

export interface DocumentHeaderProps {
  /** The file's path inside the system. */
  path: string
  /** The project or breakthrough this document is, which has properties of its own. */
  plan?: PlanKind
  system?: System
  systemName: string
  folder?: string
  readOnly: boolean
  data: Record<string, unknown>
  /** What's wrong with the properties, if anything. */
  problem?: string
  onChange: (data: Record<string, unknown>) => void
  headText: () => string
  onHeadChange: (next: { data: Record<string, unknown>; head?: string }) => void
  onRename: (name: string) => void
  onOpen: (path: string) => void
  focusMode: boolean
  onToggleFocus: () => void
  saving: boolean
}

/** What this file is, in plain words, with its properties underneath. */
export default function DocumentHeader(p: DocumentHeaderProps) {
  const { path, system, data, problem } = p
  const [showProperties, setShowProperties] = useState(false)
  const { showProperties: showChips } = useEditorSetting()
  const about = describeFile(path, system)
  const fileName = path.split('/').pop() ?? ''
  const [title, setTitle] = useState('')
  useEffect(() => { setTitle(displayName(fileName)) }, [fileName, path])

  const { chips, description } = readChips(data, about, system)
  const isDescribed = about.type === 'Playbook' || about.type === 'SOP' || about.type === 'Agent'
  const hasProperties = isDescribed || !!p.plan || Object.keys(data).length > 0 || !!problem
  const toggle = () => setShowProperties(s => !s)

  const rename = () => {
    const name = title.trim()
    if (name && name !== displayName(fileName)) p.onRename(name)
    else setTitle(displayName(fileName))
  }

  return (
    <header className="doc-header">
      <div className="doc-top">
        <div className="file-viewer-breadcrumb">{path.split('/').join(' / ')}</div>
        <span className="doc-state" role="status">{p.saving ? 'Saving…' : ''}</span>
        <button className="file-viewer-icon-btn" onClick={p.onToggleFocus} title={p.focusMode ? 'Exit focus mode  (Esc)' : 'Focus mode'} aria-label={p.focusMode ? 'Exit focus mode' : 'Enter focus mode'}>
          {p.focusMode ? <CompressIcon size={17} /> : <ExpandIcon size={17} />}
        </button>
        {hasProperties && (
          <button className={`file-viewer-icon-btn ${showProperties ? 'active' : ''}`} onClick={toggle} title="Properties" aria-label="Show properties" aria-pressed={showProperties}>
            <PanelIcon size={17} />
          </button>
        )}
      </div>

      <div className="doc-kind">
        {(about.type === 'Playbook' || about.type === 'SOP') && <span aria-hidden="true"><PlaybookShape runBy={about.type === 'SOP' ? 'person' : 'system'} /></span>}
        {about.type === 'Agent' && <span aria-hidden="true"><AgentShape state="idle" size={14} /></span>}
        <b>{about.type}</b>
        {about.subSystem && <>
          <span aria-hidden="true">·</span>
          {about.subSystem.readme && about.subSystem.readme !== path
            ? <button onClick={() => p.onOpen(about.subSystem!.readme!)}>{about.subSystem.name}</button>
            : <span>{about.subSystem.name}</span>}
        </>}
        {about.runBy.map(agent => (
          <span key={agent.id} className="doc-kind-agent"><span aria-hidden="true">›</span><button onClick={() => p.onOpen(agent.path)}>{agent.id}</button></span>
        ))}
      </div>

      {!p.readOnly && about.canRename ? (
        <input
          className="doc-title" aria-label="File title" placeholder="Untitled" spellCheck={false}
          value={title} onChange={e => setTitle(e.target.value)} onBlur={rename}
          onKeyDown={e => {
            if (e.key === 'Enter') e.currentTarget.blur()
            else if (e.key === 'Escape') { setTitle(displayName(fileName)); setTimeout(() => (e.target as HTMLElement).blur(), 0) }
          }}
        />
      ) : <h1 className="doc-title">{about.title}</h1>}
      {description && !showProperties && <p className="doc-description" title={description}>{description}</p>}

      {hasProperties && (showChips || showProperties) && (
        <div className="doc-chips">
          {chips.map(chip => <PropertyChip key={chip.name} name={chip.name}>{chip.value}</PropertyChip>)}
          <button className="doc-link" aria-expanded={showProperties} onClick={toggle}>{showProperties ? 'Hide properties' : 'All properties'}</button>
        </div>
      )}
      {problem && !showProperties && (
        <div className="doc-problem">
          Some of this file’s properties can’t be read, so Claude may miss them too. {problem}{' '}
          <button className="doc-link" onClick={() => setShowProperties(true)}>{p.readOnly ? 'Look at them' : 'Fix them'}</button>
        </div>
      )}
      {showProperties && (
        <PropertiesCard
          key={path} plan={p.plan} about={about} system={system} systemName={p.systemName} folder={p.folder} readOnly={p.readOnly}
          data={data} problem={problem} onChange={p.onChange} headText={p.headText} onHeadChange={p.onHeadChange}
          onOpen={p.onOpen} onClose={() => setShowProperties(false)}
        />
      )}
    </header>
  )
}

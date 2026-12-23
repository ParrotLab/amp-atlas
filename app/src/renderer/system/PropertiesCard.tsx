import { useState, type ReactNode } from 'react'
import type { System } from '../../shared/system/readSystem'
import Select from '../components/Select'
import AgentOwner from './AgentOwner'
import { PropertyChip } from '../ui/Pill'
import type { FileDescription } from '../utils/describeFile'
import { readPropertiesText } from '../utils/fileDocument'
import { STATUS_OPTIONS } from '../utils/frontmatterSchemas'
import { friendlyFileName } from '../utils/naming'
import { asText, readSubSystem, statusLabel, subSystemKey, updatedLabel } from '../utils/properties'

interface Props {
  about: FileDescription
  system?: System
  systemName: string
  /** The system's own folder. */
  folder?: string
  readOnly: boolean
  data: Record<string, unknown>
  problem?: string
  onChange: (data: Record<string, unknown>) => void
  headText: () => string
  onHeadChange: (next: { data: Record<string, unknown>; head?: string }) => void
  onOpen: (path: string) => void
  onClose: () => void
}

const Row = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <div className="prop-row">
    <div className="prop-row-label">{label}</div>
    <div className="prop-row-value">{children}{hint && <small>{hint}</small>}</div>
  </div>
)

const isTextList = (value: unknown): value is string[] => Array.isArray(value) && value.every(v => typeof v === 'string')
const withCurrent = (options: string[], current: string): string[] => !current || options.includes(current) ? options : [current, ...options]

/** Every property in the file, each with the right way to change it, or all of them as text. */
export default function PropertiesCard(p: Props) {
  const { about, system, data, readOnly, problem } = p
  const [asYaml, setAsYaml] = useState(!!problem)
  const isPlaybook = about.type === 'Playbook' || about.type === 'SOP'
  const isAgent = about.type === 'Agent'

  const set = (key: string, value: unknown) => {
    const next = { ...data }
    // Picking “None” takes the line out rather than leaving an empty one.
    if (value === '') delete next[key]
    else next[key] = value
    p.onChange(next)
  }

  const subSystem = readSubSystem(data, system)
  const status = asText(data.status)
  const runMode = asText(data['run-mode'])
  const runModeWord = /^(interactive|autonomous)\b/i.exec(runMode)?.[1].toLowerCase() ?? runMode
  const shown = new Set([...(isAgent && p.folder ? ['owner', 'project'] : []), 'name', 'description', 'system', subSystemKey(data), 'run-mode', 'status', 'last-updated'])
  const others = Object.keys(data).filter(key => !shown.has(key))

  return (
    <section className="prop-card" aria-label="Properties">
      <div className="prop-card-head">
        <b>Properties · in this file</b>
        <span>
          {!problem && <button className="doc-link" onClick={() => setAsYaml(v => !v)}>{asYaml ? 'Back to the form' : readOnly ? 'View as YAML' : 'Edit as YAML'}</button>}
          <button className="doc-link quiet" onClick={p.onClose}>Close</button>
        </span>
      </div>

      {asYaml ? <YamlText problem={problem} readOnly={readOnly} start={p.headText()} onChange={p.onHeadChange} /> : <>
        {(isPlaybook || isAgent || 'name' in data) && (
          <Row label="Name" hint={readOnly || !(isPlaybook || isAgent) ? undefined : `Matches the ${isPlaybook ? 'folder' : 'file'} name. Rename it in the file list to change it.`}>
            {isPlaybook || isAgent
              ? <code>{asText(data.name) || 'None'}</code>
              : <input className="prop-input" aria-label="Name" value={asText(data.name)} disabled={readOnly} onChange={e => p.onChange({ ...data, name: e.target.value })} />}
          </Row>
        )}
        {(isPlaybook || isAgent || 'description' in data) && (
          <Row label="Description" hint={isPlaybook || isAgent ? `What Claude reads to decide when to use this ${isAgent ? 'agent' : 'playbook'}` : undefined}>
            <textarea className="prop-input" aria-label="Description" rows={4} value={typeof data.description === 'string' ? data.description : ''} disabled={readOnly} onChange={e => p.onChange({ ...data, description: e.target.value })} />
          </Row>
        )}
        <Row label="System">{p.systemName}</Row>
        {(isPlaybook || subSystemKey(data) in data) && (
          <Row label="Sub-system">
            <Select
              label="Sub-system" value={subSystem} disabled={readOnly}
              options={withCurrent(system?.subSystems.map(s => s.id) ?? [], subSystem)}
              labels={Object.fromEntries([[subSystem, friendlyFileName(subSystem)], ...(system?.subSystems ?? []).map(s => [s.id, s.name])])}
              onChange={v => set(subSystemKey(data), v)}
            />
          </Row>
        )}
        {(isPlaybook || isAgent || 'run-mode' in data) && (
          <Row label="Run mode" hint={runModeWord !== runMode ? runMode : 'Interactive needs a person there. Autonomous runs by itself.'}>
            <Select
              label="Run mode" value={runModeWord} disabled={readOnly} options={withCurrent(['interactive', 'autonomous'], runModeWord)}
              labels={{ interactive: 'Interactive', autonomous: 'Autonomous' }} onChange={v => set('run-mode', v)}
            />
          </Row>
        )}
        {isAgent && p.folder && <AgentOwner folder={p.folder} data={data} readOnly={readOnly} onSet={set} />}
        {(isPlaybook || 'status' in data) && (
          <Row label="Status">
            <Select
              label="Status" value={status} disabled={readOnly} options={withCurrent(STATUS_OPTIONS, status)}
              labels={Object.fromEntries([...STATUS_OPTIONS, status].map(s => [s, s && statusLabel(s)]).filter(([s]) => s))} onChange={v => set('status', v)}
            />
          </Row>
        )}
        {others.map(key => {
          const value = data[key]
          const label = friendlyFileName(key)
          if (typeof value === 'string') return (
            <Row key={key} label={label}><input className="prop-input" aria-label={label} value={value} disabled={readOnly} onChange={e => p.onChange({ ...data, [key]: e.target.value })} /></Row>
          )
          return <Row key={key} label={label} hint={readOnly ? undefined : 'Change it with “Edit as YAML”'}>{isTextList(value) ? value.join(', ') : asText(value) || <code>{JSON.stringify(value)}</code>}</Row>
        })}
        {'last-updated' in data && <Row label="Last updated" hint={readOnly ? undefined : 'Set for you when you change something'}>{updatedLabel(data['last-updated'])}</Row>}
      </>}

      {isPlaybook && (
        <div className="prop-system">
          <div className="prop-card-head"><b>From the system · read only</b><small>Not stored in this file</small></div>
          {about.runBy.length
            ? about.runBy.map(agent => <button key={agent.id} className="prop-agent" onClick={() => p.onOpen(agent.path)}><PropertyChip name="Run by">{agent.id}</PropertyChip></button>)
            : <PropertyChip name="Run by">{about.type === 'SOP' ? 'A person' : 'No agent yet'}</PropertyChip>}
        </div>
      )}
    </section>
  )
}

/** The properties as text. Every version that can be read is saved, like the rest of the file. */
function YamlText({ start, problem, readOnly, onChange }: { start: string; problem?: string; readOnly: boolean; onChange: Props['onHeadChange'] }) {
  const [text, setText] = useState(start)
  const [error, setError] = useState(problem)
  const type = (next: string) => {
    setText(next)
    const read = readPropertiesText(next)
    setError('problem' in read ? read.problem : undefined)
    if (!('problem' in read)) onChange(read)
  }
  return (
    <div className="prop-yaml">
      <textarea aria-label="Properties as YAML" spellCheck={false} readOnly={readOnly} rows={Math.min(24, text.split('\n').length + 1)} value={text} onChange={e => type(e.target.value)} />
      {error && <div className="doc-problem" role="alert">{error}{!readOnly && ' Your changes here are saved once this is fixed.'}</div>}
    </div>
  )
}

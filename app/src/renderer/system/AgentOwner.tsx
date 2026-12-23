import { useEffect, useState } from 'react'
import type { CompanyTeam } from '../../shared/company/about'
import type { Project } from '../../shared/work/work'
import Select from '../components/Select'
import { asText } from '../utils/properties'

interface AgentOwnerProps {
  /** The system's own folder, so only published projects are offered. */
  folder: string
  data: Record<string, unknown>
  readOnly: boolean
  onSet: (key: string, value: string) => void
}

/** Who answers for an agent, and the approved project it's for. A new agent can't go live without them. */
export default function AgentOwner({ folder, data, readOnly, onSet }: AgentOwnerProps) {
  const [team, setTeam] = useState<CompanyTeam | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  useEffect(() => {
    let gone = false
    void window.api.company.team().then(t => { if (!gone) setTeam(t) }, () => {})
    void window.api.system.work(folder).then(r => { if (!gone) setProjects(r.projects?.filter(p => p.approved && !p.state) ?? []) }, () => {})
    return () => { gone = true }
  }, [folder])

  const row = (label: string, key: string, options: string[], labels: Record<string, string>, hint: string) => {
    const value = asText(data[key])
    // GitHub usernames can be written with capitals.
    const chosen = options.find(o => o.toLowerCase() === value.toLowerCase()) ?? value
    return (
      <div className="prop-row">
        <div className="prop-row-label">{label}</div>
        <div className="prop-row-value">
          <Select label={label} placeholder="Choose one" value={chosen} disabled={readOnly} options={!chosen || options.includes(chosen) ? options : [chosen, ...options]} labels={labels} onChange={v => onSet(key, v)} />
          {!readOnly && <small>{hint}</small>}
        </div>
      </div>
    )
  }
  const people = team?.people ?? []
  return (
    <>
      {row('Owner', 'owner', people.map(p => p.login), Object.fromEntries(people.map(p => [p.login, p.name])), 'Answers for this agent, and hears about it when something goes wrong')}
      {row('Project', 'project', projects.map(p => p.path), Object.fromEntries(projects.map(p => [p.path, p.name])), team?.jobsNeedProject ? 'A new agent needs an approved project before it can go live' : 'The approved project it’s for')}
    </>
  )
}

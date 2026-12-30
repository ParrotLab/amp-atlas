import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import Select from '../components/Select'
import { useCompanyNow } from '../hooks/useCompany'
import type { Places } from '../hooks/usePlaces'
import { Page } from '../ui/Card'
import PageHeader from '../ui/PageHeader'
import { StoppedNote } from './StopAll'
import './Operations.css'

/** The heading and tabs of People & agents: who is there, and who to ask. Admins get to it from Settings. Everyone else only opens one person, from their name. */
export function PeopleFrame({ children }: { children: ReactNode }) {
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  const { pathname } = useLocation()
  return (
    <Page>
      <PageHeader title={role === 'admin' ? 'People & agents' : 'People'} subtitle={role === 'admin' ? 'Who runs what, who to ask, and the agents that help.' : undefined} crumbs={role === 'admin' ? [{ label: 'Settings', to: '/settings' }, { label: 'People & agents' }] : undefined} />
      {role === 'admin' && <nav className="page-tabs" aria-label="People & agents">
        <NavLink to="/people">People</NavLink>
        <NavLink to="/agents">Agents</NavLink>
      </nav>}
      {pathname.startsWith('/agents') && <StoppedNote />}
      {children}
    </Page>
  )
}

/** The heading and tabs of the Work Log. Everyone has the first one. Managers and admins also see what the agents are doing. */
export default function Frame({ about, actions, children }: { about?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  const { pathname } = useLocation()
  return (
    <Page>
      <PageHeader title="Work Log" subtitle={role === 'user' ? 'What’s being made in your systems.' : 'What’s being made, and what’s running.'} actions={actions} />
      <nav className="page-tabs" aria-label="Work Log">
        <NavLink to="/work" end>Drafts</NavLink>
        {role !== 'user' && (
          <>
            <NavLink to="/operations" end>Runs</NavLink>
            <NavLink to="/operations/jobs">Jobs</NavLink>
            <NavLink to="/operations/log">Action log</NavLink>
          </>
        )}
        {role === 'admin' && <NavLink to="/operations/cost">Cost and usage</NavLink>}
      </nav>
      {role !== 'user' && pathname.startsWith('/operations') && <StoppedNote />}
      {about && <p className="ops-note">{about}</p>}
      {children}
    </Page>
  )
}

interface PickProps { label: string; all?: string; value: string; options: [string, string][]; onChange: (value: string) => void }
/** One filter. Without `all`, something is always chosen. */
export const Pick = ({ label, all, value, options, onChange }: PickProps) => (
  <Select label={label} placeholder={all} required={!all} value={value} options={options.map(([v]) => v)} labels={Object.fromEntries(options)} onChange={onChange} />
)

export const PickSystem = ({ places, value, onChange }: { places: Places; value: string; onChange: (value: string) => void }) => places.systems.length > 1
  ? <Pick label="System" all="All systems" value={value} options={places.systems.map(s => [s.id, s.name])} onChange={onChange} /> : null

/** How a list is grouped. One of them is always on. */
export function GroupBy<T extends string>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="group-by">
      Group by
      <div className="segments" role="group" aria-label="Group by">
        {options.map(([v, name]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{name}</button>)}
      </div>
    </div>
  )
}

export const Stat = ({ name, value, note }: { name: string; value: ReactNode; note?: ReactNode }) => (
  <div className="stat"><span>{name}</span><b>{value}</b>{note && <small>{note}</small>}</div>
)

import type { ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import mark from '../assets/logos/amp-mark-color.png'
import { ChartIcon, ChevronRightIcon, GearIcon, HomeIcon, MailIcon, NetworkIcon, SearchIcon, TargetIcon, WorkIcon } from '../components/SystemIcons'
import { useCompanyNow } from '../hooks/useCompany'
import { useInboxCount } from '../hooks/useInboxCount'
import { useSystems } from '../hooks/useNavigationData'
import { useProfile } from '../hooks/useProfile'
import { PersonShape, SystemShape } from '../ui/Shapes'
import { primaryColor } from '../utils/appearance'
import './NewSidebar.css'
import './SearchEverything.css'

function Item({ to, also = [], icon, count, children }: { to: string; also?: string[]; icon: ReactNode; count?: number; children: ReactNode }) {
  const { pathname } = useLocation()
  const tab = also.some(path => pathname.startsWith(path))
  return (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => `rail-item${isActive || tab ? ' active' : ''}`}>
      {icon}
      <span className="rail-item-name">{children}</span>
      {!!count && <span className="rail-count" aria-label={`${count} waiting on you`}>{count}</span>}
    </NavLink>
  )
}

/** Goes to the page someone was on before. The router counts pages from 0, so there's nothing before the first. */
function Back() {
  const navigate = useNavigate()
  useLocation()
  const first = !((window.history.state as { idx?: number } | null)?.idx)
  return <button type="button" className="rail-back" disabled={first} aria-label="Back" title="Back to the last page (⌘[)" onClick={() => void navigate(-1)}><ChevronRightIcon size={16} /></button>
}

/** The v2 sidebar. Only admins see the scorecard. People and agents are in Settings. */
export default function NewSidebar({ onSearch }: { onSearch: () => void }) {
  const systems = useSystems()
  const profile = useProfile()
  const waiting = useInboxCount()
  const role = useCompanyNow()?.membership.person.role ?? 'user'

  return (
    // The "sidebar" class lets focus mode hide it.
    <aside className="sidebar rail no-select">
      <div className="rail-logo"><img src={mark} alt="" />AMP Atlas<Back /></div>
      <button type="button" className="rail-search" onClick={onSearch}><SearchIcon size={15} /><span>Search</span><kbd aria-hidden="true">⌘K</kbd></button>

      <nav className="rail-nav" aria-label="Main">
        <Item to="/" icon={<HomeIcon size={18} />}>Home</Item>
        <Item to="/planning" icon={<TargetIcon size={18} />}>Planning</Item>
        {role === 'admin' && <Item to="/scorecard" icon={<ChartIcon size={18} />}>Scorecard</Item>}
        <Item to="/map" icon={<NetworkIcon size={18} />}>Company map</Item>
        <Item to="/inbox" also={['/my-work']} icon={<MailIcon size={18} />} count={waiting}>Inbox</Item>
        <Item to="/work" also={['/operations']} icon={<WorkIcon size={18} />}>Work Log</Item>

        {systems.length > 0 && <div className="rail-label">Systems</div>}
        {systems.map(s => <Item key={s.id} to={`/system/${s.id}`} icon={<SystemShape color={primaryColor(s.gradient)} icon={s.icon} size={24} />}>{s.name}</Item>)}

        <div className="rail-space" />
        <Item to="/settings" also={['/people', '/agents']} icon={<GearIcon size={18} />}>Settings</Item>
      </nav>

      <div className="rail-person">
        <PersonShape name={profile.name} size={30} />
        <span>
          <b>{profile.name || '—'}</b>
          {profile.login && <small>@{profile.login}</small>}
        </span>
      </div>
    </aside>
  )
}

import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import mark from '../assets/logos/amp-mark-color.png'
import { GearIcon, HomeIcon, iconMap, LayersIcon, MailIcon, NetworkIcon, PulseIcon, SearchIcon, UsersIcon, WorkIcon } from '../components/SystemIcons'
import { useCompanyNow } from '../hooks/useCompany'
import { useInboxCount } from '../hooks/useInboxCount'
import { useSystems } from '../hooks/useNavigationData'
import { useProfile } from '../hooks/useProfile'
import { PersonShape } from '../ui/Shapes'
import './NewSidebar.css'
import './SearchEverything.css'

function Item({ to, icon, count, children }: { to: string; icon: ReactNode; count?: number; children: ReactNode }) {
  return (
    <NavLink to={to} end={to === '/'} className="rail-item">
      {icon}
      <span className="rail-item-name">{children}</span>
      {!!count && <span className="rail-count" aria-label={`${count} waiting on you`}>{count}</span>}
    </NavLink>
  )
}

/** The v2 sidebar. Only managers and admins see Operations. */
export default function NewSidebar({ onSearch }: { onSearch: () => void }) {
  const systems = useSystems()
  const profile = useProfile()
  const waiting = useInboxCount()
  const role = useCompanyNow()?.membership.person.role ?? 'user'

  return (
    // Keeps the "sidebar" class so focus mode hides it like the current one.
    <aside className="sidebar rail no-select">
      <div className="rail-logo"><img src={mark} alt="" />AMP Atlas</div>
      <button type="button" className="rail-search" onClick={onSearch}><SearchIcon size={15} /><span>Search</span><kbd aria-hidden="true">⌘K</kbd></button>

      <nav className="rail-nav" aria-label="Main">
        <Item to="/" icon={<HomeIcon size={18} />}>Home</Item>
        <Item to="/map" icon={<NetworkIcon size={18} />}>Company map</Item>
        <Item to="/inbox" icon={<MailIcon size={18} />} count={waiting}>Inbox</Item>
        {role !== 'user' && <Item to="/operations" icon={<PulseIcon size={18} />}>Operations</Item>}
        <Item to="/people" icon={<UsersIcon size={18} />}>People & agents</Item>
        <Item to="/work" icon={<WorkIcon size={18} />}>Work</Item>

        {systems.length > 0 && <div className="rail-label">Systems</div>}
        {systems.map(sys => {
          const Icon = iconMap[sys.icon] ?? LayersIcon
          return <Item key={sys.id} to={`/system/${sys.id}`} icon={<Icon size={18} />}>{sys.name}</Item>
        })}

        <div className="rail-space" />
        <Item to="/settings" icon={<GearIcon size={18} />}>Settings</Item>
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

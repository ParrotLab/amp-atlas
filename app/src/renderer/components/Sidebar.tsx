import { NavLink } from 'react-router-dom'
import mark from '../assets/logos/amp-mark-color.png'
import { iconMap, GlobeIcon, MailIcon, GearIcon } from './SystemIcons'
import { useReviewCount, useSystems } from '../hooks/useNavigationData'
import { useProfile } from '../hooks/useProfile'
import './Sidebar.css'

export default function Sidebar() {
  const systems = useSystems()
  const profile = useProfile()
  const reviewCount = useReviewCount(profile.login)

  return (
    <aside className="sidebar no-select">
      <div className="sidebar-logo">
        <img src={mark} className="sidebar-logo-mark" alt="AMP Atlas" />
        <span className="sidebar-logo-text">AMP Atlas</span>
      </div>

      <nav className="sidebar-nav">
        <NavLink to="/" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`} end>
          <GlobeIcon size={18} /> Dashboard
        </NavLink>
        <NavLink to="/inbox" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <MailIcon size={18} /> Inbox
          {reviewCount > 0 && <span className="nav-badge">{reviewCount}</span>}
        </NavLink>

        <div className="nav-divider" />

        {systems.map(sys => {
          const Icon = iconMap[sys.icon]
          return (
            <NavLink key={sys.id} to={`/system/${sys.id}`} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              {Icon ? <Icon size={18} /> : <span style={{ fontSize: '16px' }}>◇</span>}
              {sys.name}
            </NavLink>
          )
        })}

        {/* Second divider only when there are systems, so the empty state shows a single divider. */}
        {systems.length > 0 && <div className="nav-divider" />}

        <NavLink to="/settings" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <GearIcon size={18} /> Settings
        </NavLink>
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-avatar">
          {(profile.name || '?').charAt(0).toUpperCase()}
          <div className="online-dot" />
        </div>
        <div>
          <div className="sidebar-user-name">{profile.name || '—'}</div>
          {profile.login && <div className="sidebar-user-org">@{profile.login}</div>}
        </div>
      </div>
    </aside>
  )
}

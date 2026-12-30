import { NavLink } from 'react-router-dom'

/** The two halves of the inbox: what waits on you, and everything that's yours. */
export default function InboxTabs() {
  return (
    <nav className="page-tabs" aria-label="Inbox">
      <NavLink to="/inbox">Waiting on you</NavLink>
      <NavLink to="/my-work">Your work</NavLink>
    </nav>
  )
}

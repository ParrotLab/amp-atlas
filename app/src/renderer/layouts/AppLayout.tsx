import { useState, useEffect } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import AskClaude from '../ask/AskClaude'
import NewSidebar from './NewSidebar'
import SearchEverything from './SearchEverything'
import NamePromptModal from '../components/NamePromptModal'
import { useLive } from '../hooks/useLive'
import { useOnline } from '../hooks/useOnline'
import { useProfile } from '../hooks/useProfile'
import { getSystem } from '../utils/systemStore'
import { logCrumb } from '../utils/breadcrumb'
import './AppLayout.css'

/** Human label for the current route, for the activity log. */
function routeLabel(pathname: string): string {
  if (pathname === '/') return 'opened Home'
  if (pathname === '/inbox') return 'opened Inbox'
  if (pathname.startsWith('/settings')) return 'opened Settings'
  const sys = pathname.match(/^\/system\/([^/]+)/)
  if (sys) return `opened system "${getSystem(sys[1])?.name ?? sys[1]}"`
  const rev = pathname.match(/^\/review\/([^/]+)\/([^/]+)/)
  if (rev) return `opened review #${rev[2]} in "${getSystem(rev[1])?.name ?? rev[1]}"`
  return `navigated to ${pathname}`
}

export default function AppLayout() {
  const online = useOnline()
  const profile = useProfile()
  const [nameDismissed, setNameDismissed] = useState(false)
  const location = useLocation()

  // ⌘K searches everything. Inside a system, ⌘P still searches only its files.
  const [searching, setSearching] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k') return
      e.preventDefault()
      setSearching(v => !v)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const navigate = useNavigate()
  useEffect(() => {
    const open = () => void window.api.app.waitingPage().then(page => { if (page) void navigate(page) }, () => {})
    open()
    return window.api.app.onPageWaiting(open)
  }, [navigate])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key !== '[' || e.shiftKey || e.altKey) return
      // In a document, it can mean something else.
      if (e.defaultPrevented || (e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable="true"]')) return
      if ((window.history.state as { idx?: number } | null)?.idx) void navigate(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  useLive()

  useEffect(() => { logCrumb(routeLabel(location.pathname)) }, [location.pathname])

  return (
    <div className="app-layout">
      <NewSidebar onSearch={() => setSearching(true)} />
      <main className="app-main">
        {!online && (
          <div className="offline-pill" role="status">
            <span className="offline-dot" /> You're offline
          </div>
        )}
        <Outlet />
      </main>
      <AskClaude />
      {searching && <SearchEverything onClose={() => setSearching(false)} />}
      <NamePromptModal
        isOpen={profile.needsName && !nameDismissed}
        onSave={(n) => profile.saveName(n)}
        onSkip={() => setNameDismissed(true)}
      />
    </div>
  )
}

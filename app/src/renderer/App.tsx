import type { ReactNode } from 'react'
import { HashRouter, Routes, Route, useParams } from 'react-router-dom'
import AppLayout from './layouts/AppLayout'
import Dashboard from './pages/Dashboard'
import SystemOverview from './pages/SystemOverview'
import Settings from './pages/Settings'
import Inbox from './pages/Inbox'
import Review from './pages/Review'
import Connect from './pages/Connect'
import { FindCompany, GetSystems, SignIn } from './pages/Welcome'
import { useAuth } from './hooks/useAuth'
import { useCompany } from './hooks/useCompany'
import { useNewLook } from './utils/newLook'

// Key by systemId so switching systems fully remounts the view — no stale tabs,
// drafts, git status, or PR state leaking from the previous system.
function SystemRoute() {
  const { systemId } = useParams()
  return <SystemOverview key={systemId} />
}

/** In the new look, Atlas opens once it knows the person's company and role. */
function CompanyGate({ children }: { children: ReactNode }) {
  const { status, progress, gettingReady, check, join, sync, open } = useCompany()
  if (!status) return null // brief: finding the company
  if (status.state !== 'joined') return <FindCompany status={status} onJoin={join} onCheck={check} />
  if (gettingReady) return <GetSystems membership={status.membership} progress={progress} onRetry={sync} onOpen={open} />
  return children
}

export default function App() {
  const newLook = useNewLook()
  const { status, refresh } = useAuth()
  if (!status) return null // brief: loading auth status
  // Require a GitHub connection to use the app. Not connected (first run OR after sign-out) → Connect.
  if (!status.connected) return newLook ? <SignIn onConnected={refresh} /> : <Connect onConnected={refresh} />
  const pages = (
    <HashRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/inbox" element={<Inbox />} />
          <Route path="/review/:systemId/:prNumber" element={<Review />} />
          <Route path="/system/:systemId" element={<SystemRoute />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Routes>
    </HashRouter>
  )
  return newLook ? <CompanyGate>{pages}</CompanyGate> : pages
}

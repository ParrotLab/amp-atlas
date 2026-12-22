import type { ReactNode } from 'react'
import { HashRouter, Routes, Route, useParams } from 'react-router-dom'
import AppLayout from './layouts/AppLayout'
import Dashboard from './pages/Dashboard'
import Home from './pages/Home'
import SystemOverview from './pages/SystemOverview'
import Settings from './pages/Settings'
import NewSettings from './pages/NewSettings'
import ClosedSystem from './pages/ClosedSystem'
import Inbox from './pages/Inbox'
import Operations from './pages/Operations'
import RunPage from './operations/RunPage'
import Review from './pages/Review'
import Connect from './pages/Connect'
import { FindCompany, GetSystems, SignIn } from './pages/Welcome'
import Work from './pages/Work'
import SubSystem from './pages/SubSystem'
import CompanyMap from './pages/CompanyMap'
import People from './pages/People'
import AgentPage from './pages/AgentPage'
import { useAuth } from './hooks/useAuth'
import { CompanyContext, useCompany } from './hooks/useCompany'
import { useSystems } from './hooks/useNavigationData'
import { useNewLook } from './utils/newLook'

// Key by systemId so switching systems fully remounts the view — no stale tabs,
// drafts, git status, or PR state leaking from the previous system.
function SystemRoute() {
  const { systemId } = useParams()
  return <SystemOverview key={systemId} />
}

/** Says why when a page belongs to a system the person can't open. */
function OpenSystem({ children }: { children: ReactNode }) {
  const { systemId = '' } = useParams()
  const newLook = useNewLook()
  const systems = useSystems()
  return newLook && !systems.some(s => s.id === systemId) ? <ClosedSystem id={systemId} /> : children
}

const SettingsRoute = () => useNewLook() ? <NewSettings /> : <Settings />

/** In the new look, Atlas opens once it knows the person's company and role. */
function CompanyGate({ children }: { children: ReactNode }) {
  const { status, progress, gettingReady, updating, updatedAt, check, join, sync, open } = useCompany()
  if (!status) return null // brief: finding the company
  if (status.state !== 'joined') return <FindCompany status={status} onJoin={join} onCheck={check} />
  if (gettingReady) return <GetSystems membership={status.membership} progress={progress} onRetry={sync} onOpen={open} />
  return <CompanyContext value={{ membership: status.membership, progress, updating, updatedAt, sync }}>{children}</CompanyContext>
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
          <Route path="/" element={newLook ? <Home /> : <Dashboard />} />
          <Route path="/inbox/:itemId?" element={<Inbox />} />
          <Route path="/review/:systemId/:prNumber" element={<OpenSystem><Review /></OpenSystem>} />
          <Route path="/system/:systemId" element={<OpenSystem><SystemRoute /></OpenSystem>} />
          {newLook && (
            <>
              <Route path="/map/:systemId?" element={<CompanyMap />} />
              <Route path="/work" element={<Work />} />
              <Route path="/operations/:tab?" element={<Operations />} />
              <Route path="/operations/runs/:runId" element={<RunPage />} />
              <Route path="/people/:login?" element={<People />} />
              <Route path="/agent/:systemId/:agentId" element={<OpenSystem><AgentPage /></OpenSystem>} />
              <Route path="/system/:systemId/sub/:subId/:tab?" element={<OpenSystem><SubSystem /></OpenSystem>} />
            </>
          )}
          <Route path="/settings/:section?" element={<SettingsRoute />} />
        </Route>
      </Routes>
    </HashRouter>
  )
  return newLook ? <CompanyGate>{pages}</CompanyGate> : pages
}

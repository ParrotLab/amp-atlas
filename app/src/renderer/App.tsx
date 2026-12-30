import { useEffect, useState, type ReactNode } from 'react'
import { HashRouter, Routes, Route, useParams } from 'react-router-dom'
import { Opening } from './components/CouldNotOpen'
import AppLayout from './layouts/AppLayout'
import Home from './pages/Home'
import SystemOverview from './pages/SystemOverview'
import NewSettings from './pages/NewSettings'
import ClosedSystem from './pages/ClosedSystem'
import Inbox from './pages/Inbox'
import MyWork from './pages/MyWork'
import BreakthroughPage from './pages/BreakthroughPage'
import Operations from './pages/Operations'
import JobPage from './operations/JobPage'
import RunPage from './operations/RunPage'
import Review from './pages/Review'
import { FindCompany, GetSystems, SignIn } from './pages/Welcome'
import Planning from './pages/Planning'
import ProjectPage from './pages/ProjectPage'
import ScorecardPage from './scorecard/ScorecardPage'
import Work from './pages/Work'
import SubSystem from './pages/SubSystem'
import CompanyMap from './pages/CompanyMap'
import Agents from './pages/Agents'
import People from './pages/People'
import AgentPage from './pages/AgentPage'
import { useAuth } from './hooks/useAuth'
import { CompanyContext, useCompany } from './hooks/useCompany'
import { useSystems } from './hooks/useNavigationData'
import { onShowDraft } from './utils/openVersion'

// Key by systemId so switching systems fully remounts the view — no stale tabs,
// drafts, git status, or PR state leaking from the previous system. The same goes for
// a draft that was made somewhere else while the system was open.
function SystemRoute() {
  const { systemId } = useParams()
  const [shown, setShown] = useState(0)
  useEffect(() => onShowDraft(() => setShown(n => n + 1)), [])
  return <SystemOverview key={`${systemId} ${shown}`} />
}

/** Says why when a page belongs to a system the person can't open. */
function OpenSystem({ children }: { children: ReactNode }) {
  const { systemId = '' } = useParams()
  const systems = useSystems()
  return !systems.some(s => s.id === systemId) ? <ClosedSystem id={systemId} /> : children
}

/** Atlas opens once it knows the person's company and role. */
function CompanyGate({ children }: { children: ReactNode }) {
  const { status, progress, gettingReady, updating, updatedAt, check, join, sync, open } = useCompany()
  if (!status) return <Opening>Finding your company…</Opening>
  if (status.state !== 'joined') return <FindCompany status={status} onJoin={join} onCheck={check} />
  if (gettingReady) return <GetSystems membership={status.membership} progress={progress} onRetry={sync} onOpen={open} />
  return <CompanyContext value={{ membership: status.membership, progress, updating, updatedAt, sync }}>{children}</CompanyContext>
}

export default function App() {
  const { status, refresh } = useAuth()
  if (!status) return <Opening>Opening Atlas…</Opening>
  // On the first run, and after signing out.
  if (!status.connected) return <SignIn onConnected={refresh} />
  return (
    <CompanyGate>
      <HashRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/planning" element={<Planning />} />
            <Route path="/planning/project/:systemId/*" element={<OpenSystem><ProjectPage /></OpenSystem>} />
            <Route path="/planning/breakthrough/:systemId/*" element={<OpenSystem><BreakthroughPage /></OpenSystem>} />
            <Route path="/scorecard" element={<ScorecardPage />} />
            <Route path="/inbox/:itemId?" element={<Inbox />} />
            <Route path="/my-work" element={<MyWork />} />
            <Route path="/review/:systemId/:prNumber" element={<OpenSystem><Review /></OpenSystem>} />
            <Route path="/system/:systemId" element={<OpenSystem><SystemRoute /></OpenSystem>} />
            <Route path="/map/:systemId?" element={<CompanyMap />} />
            <Route path="/work/:tab?" element={<Work />} />
            <Route path="/operations/:tab?" element={<Operations />} />
            <Route path="/operations/jobs/:system/:jobId" element={<JobPage />} />
            <Route path="/operations/runs/:runId" element={<RunPage />} />
            <Route path="/people/:login?" element={<People />} />
            <Route path="/agents" element={<Agents />} />
            <Route path="/agent/:systemId/:agentId" element={<OpenSystem><AgentPage /></OpenSystem>} />
            <Route path="/system/:systemId/sub/:subId/:tab?" element={<OpenSystem><SubSystem /></OpenSystem>} />
            <Route path="/settings/:section?" element={<NewSettings />} />
          </Route>
        </Routes>
      </HashRouter>
    </CompanyGate>
  )
}

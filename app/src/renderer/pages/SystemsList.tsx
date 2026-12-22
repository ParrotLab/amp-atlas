import { useState } from 'react'
import { iconMap, PencilIcon, RefreshIcon } from '../components/SystemIcons'
import NewSystemModal from '../components/NewSystemModal'
import ResyncModal from '../components/ResyncModal'
import { useToast } from '../components/Toast'
import { useCompanyNow } from '../hooks/useCompany'
import { useSystems } from '../hooks/useNavigationData'
import { primaryColor, softTint } from '../utils/appearance'
import { useNewLook } from '../utils/newLook'
import { removeSystem, SystemConfig } from '../utils/systemStore'
import AddCompanySystem from './AddCompanySystem'
import './Settings.css'

/** Every system on this computer, with what a person can do to each one. */
export default function SystemsList() {
  const newLook = useNewLook()
  const systems = useSystems()
  const [editSystem, setEditSystem] = useState<SystemConfig | null>(null)
  const [resyncFor, setResyncFor] = useState<SystemConfig | null>(null)
  const [showAddSystem, setShowAddSystem] = useState(false)
  const [addingCompany, setAddingCompany] = useState(false)
  const admin = useCompanyNow()?.membership.person.role === 'admin'
  const { showToast } = useToast()

  // Step 1: user clicks Re-sync on a system row.
  const handleResyncClick = async (sys: SystemConfig) => {
    if (!sys.folderPath) return
    const r = await window.api.git.hasUnpublishedWork(sys.folderPath)
    if (r.ok && r.hasWork) { setResyncFor(sys); return }  // ask what to do first
    void confirmAndResync(sys)                             // clean: straight to strong-warning confirm
  }

  // Steps 3–4: strong-warning confirm, then hard reset.
  const confirmAndResync = async (sys: SystemConfig) => {
    if (!sys.folderPath) return
    const ok = window.confirm(
      `This replaces everything in "${sys.name}" with the Live Version from GitHub.\n\n` +
      `Any unpublished changes will be gone. This can't be undone.`,
    )
    if (!ok) return
    const r = await window.api.git.resyncFromLive(sys.folderPath)
    if (r.ok) showToast(`${sys.name} is back in sync with the Live Version.`)
    else showToast("Couldn't re-sync.", { label: 'Retry', onClick: () => { void confirmAndResync(sys) } })
  }

  const handleRemoveSystem = (systemId: string, systemName: string) => {
    const confirmed = window.confirm(`Remove "${systemName}"?\n\nThis only removes it from AMP Atlas — your files won't be deleted.`)
    if (!confirmed) return
    const folder = systems.find(s => s.id === systemId)?.folderPath
    const updated = removeSystem(systemId)
    if (folder && !updated.some(s => s.folderPath === folder)) void window.api.system.forgetFolder(folder)
  }

  return (
    <>
      <div className="settings-section">
        <div className="settings-section-header">
          <span className="settings-section-title">Your Systems</span>
          <span>
            <button className="settings-add-btn" onClick={() => setShowAddSystem(true)}>{admin ? '+ Add a folder of your own' : '+ Add System'}</button>
            {admin && <button className="settings-add-btn" onClick={() => setAddingCompany(true)}>+ Add a company system</button>}
          </span>
        </div>
        <div className="settings-systems">
          {systems.map(sys => (
            <div key={sys.id} className="settings-system">
              <div className="settings-system-color" style={{ background: softTint(primaryColor(sys.gradient)) }}>
                {(() => { const Icon = iconMap[sys.icon]; return Icon ? <Icon size={20} /> : sys.name.charAt(0) })()}
              </div>

              <div className="settings-system-info">
                <div className="settings-system-name">{sys.name}</div>
                {sys.folderPath ? (
                  <div className="settings-system-path">{sys.folderPath}</div>
                ) : (
                  <div className="settings-system-path empty">No folder connected</div>
                )}
              </div>

              <div className="settings-system-actions">
                {/* Atlas would add a company's system again, so only people's own can go. */}
                {!(newLook && sys.company) && (
                  <button className="settings-btn danger" onClick={() => handleRemoveSystem(sys.id, sys.name)}>Remove</button>
                )}
                {sys.folderPath && (
                  <button className="settings-btn subtle" onClick={() => handleResyncClick(sys)}>
                    <RefreshIcon size={14} /> Re-sync
                  </button>
                )}
                <button className="settings-btn" onClick={() => setEditSystem(sys)}>
                  <PencilIcon size={14} /> Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <ResyncModal
        isOpen={resyncFor !== null}
        systemName={resyncFor?.name ?? ''}
        onPublishFirst={() => { const s = resyncFor; setResyncFor(null); if (s) showToast(`Open ${s.name} and publish your draft first.`) }}
        onDiscard={() => { const s = resyncFor; setResyncFor(null); if (s) void confirmAndResync(s) }}
        onClose={() => setResyncFor(null)}
      />
      {addingCompany && <AddCompanySystem onClose={() => setAddingCompany(false)} />}
      <NewSystemModal
        isOpen={showAddSystem || !!editSystem}
        system={editSystem}
        onClose={() => { setShowAddSystem(false); setEditSystem(null) }}
        onCreated={() => {}}
      />
    </>
  )
}

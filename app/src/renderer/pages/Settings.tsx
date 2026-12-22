import { useState, useEffect } from 'react'
import { useProfile } from '../hooks/useProfile'
import { useSupport } from '../hooks/useSupport'
import { setNewLook } from '../utils/newLook'
import { signOut } from '../utils/signOut'
import SystemsList from './SystemsList'
import './Settings.css'

/** Settings in the old look. NewSettings replaces it. */
export default function Settings() {
  const [identity, setIdentity] = useState<{ login: string } | null>(null)
  const [appVersion, setAppVersion] = useState('')
  const profile = useProfile()
  const support = useSupport()

  useEffect(() => {
    window.api.auth.identity().then(r => setIdentity(r.identity))
    window.api.app.version().then(setAppVersion)
  }, [])

  return (
    <div className="settings-page">
      <div className="settings-inner">
        <div className="settings-header">
          <h1 className="settings-title">Settings</h1>
          <p className="settings-subtitle">Manage your systems and preferences.</p>
        </div>

        <SystemsList />

        <div className="settings-section">
          <div className="settings-section-title" style={{ marginBottom: '14px' }}>Account</div>
          <div className="settings-info-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div className="settings-info-label">Publishing &amp; review</div>
              <div className="settings-info-value">{identity ? `Signed in as ${profile.name ? `${profile.name} · ` : ''}@${identity.login}` : 'Signed in.'}</div>
            </div>
            <button className="settings-btn danger" onClick={() => void signOut()}>Sign out</button>
          </div>
        </div>

        <div className="settings-section">
          <div className="settings-section-title" style={{ marginBottom: '14px' }}>Appearance</div>
          <div className="settings-info-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div className="settings-info-label">New look</div>
              <div className="settings-info-value">Try the new Atlas layout. Your systems, tabs and drafts stay the same, and you can switch back anytime.</div>
            </div>
            <button className="settings-btn" style={{ flexShrink: 0 }} onClick={() => setNewLook(true)}>Turn on</button>
          </div>
        </div>

        <div className="settings-section">
          <div className="settings-section-title" style={{ marginBottom: '14px' }}>About</div>
          <div className="settings-info-card">
            <div className="settings-info-label">Version</div>
            <div className="settings-info-value">AMP Atlas{appVersion ? ` v${appVersion}` : ''}</div>
          </div>
        </div>

        <div className="settings-section">
          <div className="settings-section-title" style={{ marginBottom: '14px' }}>Diagnostics</div>
          <div className="settings-info-card">
            <div className="settings-info-label">Something not working?</div>
            <div className="settings-info-value">Copy your logs or send a report so we can help.</div>
            <div className="settings-diagnostics-actions">
              <button className="settings-btn" onClick={() => void support.copyLogs()}>Copy logs</button>
              <button className="settings-btn" onClick={support.revealLogs}>Reveal log file</button>
              <button className="settings-btn primary" onClick={() => void support.report()}>Report a problem</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

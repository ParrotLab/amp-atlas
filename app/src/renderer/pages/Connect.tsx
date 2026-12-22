import { useSignIn } from '../hooks/useSignIn'
import './Connect.css'

export default function Connect({ onConnected }: { onConnected: () => void }) {
  const { device, status, error, start } = useSignIn(onConnected)

  return (
    <div className="connect-screen">
      <div className="connect-card">
        <div className="connect-title">Connect to GitHub</div>
        <div className="connect-sub">AMP Atlas works with your team's GitHub. Connect once to publish and review.</div>
        {!device && status === 'idle' && <button className="connect-btn" onClick={start}>Connect to GitHub</button>}
        {device && (
          <div className="connect-code-wrap">
            <div className="connect-code-label">Enter this code on GitHub (we copied it for you):</div>
            <div className="connect-code">{device.userCode}</div>
            <button className="connect-btn" onClick={() => window.open(device.verificationUri)}>Open GitHub</button>
            <div className="connect-waiting">Waiting for you to approve…</div>
          </div>
        )}
        {status === 'waiting' && !device && <div className="connect-waiting">Starting…</div>}
        {status === 'error' && <div className="connect-error">{error} <button className="connect-link" onClick={start}>Try again</button></div>}
      </div>
    </div>
  )
}

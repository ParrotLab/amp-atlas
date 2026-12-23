import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import { FolderIcon, ShieldIcon } from '../components/SystemIcons'
import { useCompanyNow } from '../hooks/useCompany'
import { PersonShape } from '../ui/Shapes'
import './NewSettings.css'

function Page({ icon, title, children, action }: { icon: ReactNode; title: string; children: ReactNode; action?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <div className="closed-page">
      <section className="closed">
        <span className="closed-mark" aria-hidden="true">{icon}</span>
        <h1>{title}</h1>
        {children}
        <div className="closed-actions">
          <Button variant="outline" onClick={() => void navigate('/')}>Back to Home</Button>
          {action}
        </div>
      </section>
    </div>
  )
}

/** Shown in place of a system that isn't in the person's list: not shared with them, not here yet, or gone. */
export default function ClosedSystem({ id }: { id: string }) {
  const company = useCompanyNow()
  const [copied, setCopied] = useState(false)
  const closed = company?.membership.closed.find(s => s.id === id)
  const coming = company?.membership.systems.find(s => s.id === id)

  if (closed) {
    const copy = async () => {
      await navigator.clipboard.writeText(`Hi! Could I get access to ${closed.name} in Atlas? My GitHub username is ${company!.membership.person.login}.`)
      setCopied(true)
    }
    return (
      <Page
        icon={<ShieldIcon size={24} />} title={`${closed.name} isn’t shared with you`}
        action={<Button variant="primary" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy a message to ask'}</Button>}
      >
        <p>Its playbooks and files are only open to the people who work in it.</p>
        <span className="closed-person"><PersonShape name={closed.manager} size={24} />{closed.manager} manages this system</span>
        <small>An admin can add it to your systems in the company’s settings.</small>
      </Page>
    )
  }
  if (coming) {
    const copy = company!.progress?.systems.find(s => s.id === id)
    return (
      <Page
        icon={<FolderIcon size={24} />} title={`${coming.name} isn’t on this computer yet`}
        action={<Button variant="primary" disabled={company!.updating} onClick={() => void company!.sync()}>{company!.updating ? 'Downloading…' : 'Try again'}</Button>}
      >
        <p>{copy?.state === 'failed' && copy.message ? copy.message : 'It opens here as soon as it’s downloaded.'}</p>
      </Page>
    )
  }
  return (
    <Page icon={<FolderIcon size={24} />} title="This system isn’t here anymore">
      <p>It was removed from Atlas, or it’s no longer shared with you. Ask an admin if you still need it.</p>
    </Page>
  )
}

import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { nameForRepo, type RepoChoice, type RepoLook } from '../../shared/company/newSystem'
import Button from '../components/Button'
import Input from '../components/Input'
import Modal from '../components/Modal'
import Select from '../components/Select'
import { useToast } from '../components/Toast'
import { useCompanyNow } from '../hooks/useCompany'
import Pill from '../ui/Pill'
import { GRADIENTS, primaryColor } from '../utils/appearance'
import { getSystems } from '../utils/systemStore'
import { count, when } from '../utils/when'
import './AddCompanySystem.css'

const STEPS = ['Repo', 'Check', 'Details']
const COLORS = GRADIENTS.map(g => primaryColor(g.value))
const FAILED = 'Something went wrong. Try again.'

function Found({ good, about, children }: { good: boolean; about: string; children: string }) {
  return <li className={good ? 'good' : ''}><span>{about}</span><small>{children}</small></li>
}

/** An admin picks one of the company's repos, sees what Atlas finds in it, and adds it to the company. */
export default function AddCompanySystem({ onClose }: { onClose: () => void }) {
  const company = useCompanyNow()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [step, setStep] = useState(0)
  const [repos, setRepos] = useState<RepoChoice[] | null>(null)
  const [search, setSearch] = useState('')
  const [repo, setRepo] = useState('')
  const [look, setLook] = useState<RepoLook | null>(null)
  const [name, setName] = useState('')
  const [summary, setSummary] = useState('')
  const [manager, setManager] = useState('')
  const [color, setColor] = useState(COLORS[0])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let here = true
    void window.api.company.repos().then(r => {
      if (!here) return
      if (r.repos) setRepos(r.repos)
      else setError(r.error ?? FAILED)
    })
    return () => { here = false }
  }, [])

  const check = async () => {
    setBusy('Downloading and checking it…')
    setError('')
    const r = await window.api.company.look(repo)
    setBusy('')
    if (!r.look) { setError(r.error ?? FAILED); return }
    if (look?.repo !== repo) {
      setName(nameForRepo(repo))
      setSummary('')
      setManager('')
      setColor(COLORS.find(c => !r.look!.taken.includes(c)) ?? COLORS[0])
    }
    setLook(r.look)
    setStep(1)
  }

  const add = async () => {
    setBusy('Adding it…')
    setError('')
    const r = await window.api.company.addSystem({ repo, name, summary, color, manager })
    if (!r.ok) { setBusy(''); setError(r.error ?? FAILED); return }
    const mine = () => getSystems().find(s => s.company === r.id)
    await company?.sync()
    // An update that was already running started before the system was there.
    if (!mine()) await company?.sync()
    const added = mine()
    showToast(`${name.trim()} is in Atlas.`)
    onClose()
    if (added) navigate(`/system/${added.id}`)
  }

  const shown = repos?.filter(r => r.repo.toLowerCase().includes(search.trim().toLowerCase())) ?? []
  const problems = look?.checks.flatMap(c => c.problems) ?? []
  const chosen = look?.managers.find(m => m.login === manager)
  const others = look?.seenBy.filter(n => n !== company?.membership.person.name) ?? []

  return (
    <Modal
      isOpen
      onClose={() => { if (!busy) onClose() }}
      maxWidth={580}
      title="Add a company system"
      subtitle="Atlas checks the repo before adding it to your company."
      footer={
        <>
          <Button variant="ghost" disabled={!!busy} onClick={() => { setError(''); if (step) setStep(step - 1); else onClose() }}>{step ? 'Back' : 'Cancel'}</Button>
          {step === 0 && <Button variant="primary" disabled={!repo || !!busy} onClick={() => void check()}>{busy || 'Check it'}</Button>}
          {step === 1 && <Button variant="primary" onClick={() => setStep(2)}>Continue</Button>}
          {step === 2 && <Button variant="primary" disabled={!name.trim() || !manager || !!busy} onClick={() => void add()}>{busy || 'Add to Atlas'}</Button>}
        </>
      }
    >
      <ol className="add-steps" aria-label="Steps">
        {STEPS.map((s, i) => <li key={s} aria-current={i === step ? 'step' : undefined}><Pill tone={i < step ? 'good' : i === step ? 'brand' : undefined}>{`${i + 1} ${s}`}</Pill></li>)}
      </ol>

      {step === 0 && (
        <>
          {repos && repos.length > 6 && <Input search aria-label="Find a repo" placeholder="Find a repo" value={search} onChange={e => setSearch(e.target.value)} />}
          {!repos && !error && <p className="add-note">Looking for your company’s repos…</p>}
          {repos && !shown.length && <p className="add-note">{search ? 'No repo has that name.' : 'Every repo you can open is already in Atlas. Make the new one on GitHub first.'}</p>}
          <div className="add-repos" role="radiogroup" aria-label="Repo">
            {shown.map(r => (
              <label key={r.repo} className={r.repo === repo ? 'chosen' : ''}>
                <input type="radio" name="repo" checked={r.repo === repo} disabled={!!busy} onChange={() => setRepo(r.repo)} />
                <span>{r.repo}</span>
                {!r.private && <Pill tone="warning">Public</Pill>}
                <small>{r.updatedAt ? `Changed ${when(r.updatedAt)}` : 'Empty'}</small>
              </label>
            ))}
          </div>
          {repos?.find(r => r.repo === repo)?.private === false && <p className="add-note">Anyone on the internet can read a public repo. Make it private on GitHub if it has company information in it.</p>}
        </>
      )}

      {step === 1 && look && (
        <>
          <p className="add-repo">{look.repo}</p>
          <ul className="add-found" aria-label="What Atlas found">
            <Found good={look.subSystems.length > 0} about="Sub-systems">{look.subSystems.map(s => s.name).join(' · ') || 'None yet'}</Found>
            <Found good={look.playbooks + look.sops > 0} about="Playbooks and SOPs">{look.playbooks + look.sops ? `${count(look.playbooks, 'playbook')}, ${count(look.sops, 'SOP')}` : 'None yet'}</Found>
            <Found good={look.agents.length > 0} about="Agents">{look.agents.join(' · ') || 'None yet'}</Found>
            <Found good={!problems.length} about="Health check">{problems.length ? `${count(problems.length, 'thing')} to fix` : 'Everything is in order'}</Found>
          </ul>
          {problems.length > 0 && (
            <details className="add-problems">
              <summary>See what to fix</summary>
              <ul>{problems.slice(0, 20).map((p, i) => <li key={i}>{p.message}</li>)}{problems.length > 20 && <li>And {problems.length - 20} more.</li>}</ul>
            </details>
          )}
          {problems.length > 0 && <p className="add-note">You can add it now and fix these later. The list stays on the system’s Overview.</p>}
        </>
      )}

      {step === 2 && look && (
        <div className="add-details">
          <label><span className="modal-field-label">Name</span><Input value={name} onChange={e => setName(e.target.value)} /></label>
          <label><span className="modal-field-label">What it does</span><Input value={summary} placeholder="One sentence. You can leave this out." onChange={e => setSummary(e.target.value)} /></label>
          <div>
            <span className="modal-field-label">Manager</span>
            <Select label="Manager" required value={manager} placeholder="Choose who approves its drafts" options={look.managers.map(m => m.login)} labels={Object.fromEntries(look.managers.map(m => [m.login, m.name]))} onChange={setManager} />
            {chosen && !chosen.sees && <p className="add-note">{chosen.name} can’t open it yet. Add this system to {chosen.name}’s list in people.yaml after this.</p>}
          </div>
          <div>
            <span className="modal-field-label">Color</span>
            <div className="add-colors" role="radiogroup" aria-label="Color">
              {COLORS.map((c, i) => <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={`Color ${i + 1}${look.taken.includes(c) ? ', used by another system' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />)}
            </div>
          </div>
          <p className="add-note">{others.length ? `${others.join(', ')} will get it too, if they can open the repo on GitHub.` : 'Only you will have it until you add it to other people’s lists.'}</p>
        </div>
      )}

      {error && <p className="add-error" role="alert">{error}</p>}
    </Modal>
  )
}

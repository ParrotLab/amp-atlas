import { useState } from 'react'
import type { Guardrails } from '../../shared/company/schema'
import { ALWAYS_ASK_AT, FIRST_GUARDRAILS } from '../../shared/company/settingsEditor'
import Button from '../components/Button'
import Input from '../components/Input'
import { useToast } from '../components/Toast'
import { useCompanyNow } from '../hooks/useCompany'
import StopAll from '../operations/StopAll'
import Pill from '../ui/Pill'
import { useCompanySettings, Waiting } from './CompanySettings'
import SettingsLine from './SettingsLine'

interface NumberLineProps { title: string; note: string; dollars?: boolean; max?: number; value: string; onChange: (value: string) => void }

function NumberLine({ title, note, dollars, max, value, onChange }: NumberLineProps) {
  return (
    <SettingsLine title={title} note={note}>
      <span className="set-number">{dollars && <i aria-hidden>$</i>}<Input type="number" min="0" max={max} step={dollars ? 'any' : 1} aria-label={dollars ? `${title}, in dollars` : title} value={value} onChange={e => onChange(e.target.value)} /></span>
    </SettingsLine>
  )
}

const typed = ({ spending, sending, agents }: Guardrails) => ({
  monthly: String(spending.monthlyLimit), run: String(spending.oneRunLimit), people: String(sending.mostPeople), hour: String(sending.mostPerHour),
  sensitive: sending.alwaysAskWhenSensitive, remove: agents.canDelete, project: agents.jobsNeedApprovedProject,
})

function problemWith(f: ReturnType<typeof typed>): string | null {
  if ([f.monthly, f.run, f.people, f.hour].some(v => v.trim() === '' || !(Number(v) >= 0))) return 'Every limit needs a number.'
  if (![f.people, f.hour].every(v => Number.isInteger(Number(v)))) return 'People and messages should be whole numbers.'
  if (Number(f.people) >= ALWAYS_ASK_AT) return `A message to ${ALWAYS_ASK_AT} or more people always needs an admin, so the most is ${ALWAYS_ASK_AT - 1}.`
  if (Number(f.run) > Number(f.monthly)) return 'One run can’t spend more than the whole month.'
  return null
}

function Limits({ now, isNew, reload }: { now: Guardrails; isNew: boolean; reload: () => Promise<void> }) {
  const company = useCompanyNow()
  const { showToast } = useToast()
  const [form, setForm] = useState(() => typed(now))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (change: Partial<typeof form>) => { setForm(f => ({ ...f, ...change })); setError('') }
  const changed = isNew || JSON.stringify(form) !== JSON.stringify(typed(now))
  const problem = problemWith(form)

  const save = async () => {
    setBusy(true)
    const r = await window.api.company.changeGuardrails({
      spending: { ...now.spending, monthlyLimit: Number(form.monthly), oneRunLimit: Number(form.run) },
      sending: { mostPeople: Number(form.people), mostPerHour: Number(form.hour), alwaysAskWhenSensitive: form.sensitive },
      agents: { canPay: false, canDelete: form.remove, jobsNeedApprovedProject: form.project },
    })
    setBusy(false)
    if (!r.ok) { setError(r.error ?? 'Something went wrong. Try again.'); return }
    showToast('The guardrails are saved.')
    void reload()
    void company?.sync()
  }
  const check = (title: string, note: string, checked: boolean, onChange: (on: boolean) => void) => (
    <label className="set-line"><span><b>{title}</b><small>{note}</small></span><input type="checkbox" role="switch" className="set-switch" checked={checked} onChange={e => onChange(e.target.checked)} /></label>
  )

  return (
    <>
      {isNew && <p className="set-warning">Nobody has set these yet, so no agent may run by itself. Check these suggestions, then save them.</p>}
      <section className="set-card">
        <h3>Spending</h3>
        <NumberLine dollars title="Monthly limit for all agents" note={`Everything pauses at this amount.${now.spending.alertAtPercent.length ? ` Alerts at ${now.spending.alertAtPercent.map(p => `${p}%`).join(' and ')}.` : ''}`} value={form.monthly} onChange={monthly => set({ monthly })} />
        <NumberLine dollars title="Limit for one run" note="A run stops at this amount and its owner hears about it." value={form.run} onChange={run => set({ run })} />
      </section>
      <section className="set-card">
        <h3>Sending to people outside {company?.membership.company ?? 'the company'}</h3>
        <NumberLine max={ALWAYS_ASK_AT - 1} title="Most people one action can reach without an admin" note="Above this, an admin approves the exact message and list." value={form.people} onChange={people => set({ people })} />
        {check('Always ask when a message has sensitive information', 'Money, health, contracts, or anything a playbook marks sensitive', form.sensitive, sensitive => set({ sensitive }))}
        <NumberLine title="Most messages an agent can send in an hour" note="Stops an agent that is stuck in a loop." value={form.hour} onChange={hour => set({ hour })} />
      </section>
      <section className="set-card">
        <h3>Changing things</h3>
        {check('Agents can delete records or files', form.remove ? 'On for tools that can delete' : 'Off for every tool', form.remove, remove => set({ remove }))}
        <SettingsLine title="Agents can buy or pay" note="Agents never hold a payment account."><Pill>Never</Pill></SettingsLine>
        {check('New jobs need an owner and an approved project', 'Checked before the draft can be published', form.project, project => set({ project }))}
      </section>
      {(changed || error) && (
        <div className="set-save">
          <span role={error || problem ? 'alert' : undefined}>{error || problem || (isNew ? '' : 'You have changes that aren’t saved.')}</span>
          {!isNew && <Button variant="ghost" disabled={busy} onClick={() => { setForm(typed(now)); setError('') }}>Undo</Button>}
          <Button variant="primary" disabled={busy || !!problem} onClick={() => void save()}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      )}
    </>
  )
}

/** What agents may spend, send and change, and the button that stops them all. */
export default function GuardrailsPage() {
  const { settings, error, load } = useCompanySettings()
  return (
    <>
      {settings ? <Limits key={JSON.stringify(settings.guardrails)} now={settings.guardrails ?? FIRST_GUARDRAILS} isNew={!settings.guardrails} reload={load} /> : <Waiting error={error} load={load} />}
      <StopAll />
    </>
  )
}

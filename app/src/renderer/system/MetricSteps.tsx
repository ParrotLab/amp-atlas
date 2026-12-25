import type { ReactNode } from 'react'
import AskClaudeButton from '../ask/AskClaudeButton'
import Button from '../components/Button'
import { useCompanyNow } from '../hooks/useCompany'
import type { OpenSystem } from '../hooks/useEverySystem'
import Card from '../ui/Card'

/** What to add to a system's settings, filled in with its own sub-system. */
const example = (subSystem: string | undefined): string => `results:
  url: https://numbers.example.com/api/metrics

kpis:
  - metric: tasks-finished
    name: Tasks finished a week${subSystem ? `\n    sub-system: ${subSystem}` : ''}
    target: 10`

/** How to give a system its first numbers. Only for the people who'd see them. */
export default function MetricSteps({ system }: { system: OpenSystem }) {
  const membership = useCompanyNow()?.membership
  const { companyId, metrics } = system
  if (!membership || membership.person.role === 'user' || !companyId || metrics) return null

  const file = `config/systems/${companyId}.yaml`
  const steps: { title: string; text: string; action?: ReactNode }[] = [
    {
      title: 'Choose the numbers', text: 'Start with one for each sub-system: the number that says whether it’s working, and the goal for it.',
      action: <AskClaudeButton name={system.name} about={{ system: companyId }} />,
    },
    { title: 'Have something report them', text: 'Atlas reads the numbers from one web address, every hour. A dashboard or a service you already have can give them.' },
    {
      title: 'Add them to the settings', text: `They go in ${file}, in your company’s settings repo.`,
      action: <Button onClick={() => window.open(`https://github.com/${membership.repo}/blob/HEAD/${file}`)}>Open on GitHub</Button>,
    },
    { title: 'Get it approved', text: 'An admin approves the change. The numbers show up here after the next reading.' },
  ]
  return (
    <Card title={`Set up numbers for ${system.name}`} action={<small>None yet</small>}>
      <ol className="metric-steps">
        {steps.map(({ title, text, action }, i) => (
          <li key={title}><span className="metric-step" aria-hidden="true">{i + 1}</span><span className="row-text"><b>{title}</b><small>{text}</small></span>{action}</li>
        ))}
      </ol>
      <details className="metric-example"><summary>See what to add to the settings</summary><pre>{example(system.contents.subSystems[0]?.id)}</pre></details>
    </Card>
  )
}

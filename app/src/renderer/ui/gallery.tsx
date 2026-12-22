import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import '../styles/tokens.css'
import '../styles/fonts.css'
import '../styles/typography.css'
import '../styles/components.css'
import '../styles/global.css'
import Button from '../components/Button'
import DataTable from './DataTable'
import HoverCard from './HoverCard'
import PageHeader from './PageHeader'
import Pill, { PillTone, PropertyChip } from './Pill'
import {
  AgentShape, CompanyShape, HealthShape, LineShape, PersonShape, PlaybookShape, SubSystemShape, SystemShape, WorkShape,
} from './Shapes'

const SHAPES: [string, ReactNode][] = [
  ['Company', <CompanyShape />],
  ['System', <><SystemShape color="#8B2BFF" /><SystemShape color="#E06800" size={24} /></>],
  ['Sub-system', <><SubSystemShape progress={0.96} health="on-track" /><SubSystemShape progress={0.6} health="off-track" size={56}>60%</SubSystemShape></>],
  ['Health', <><HealthShape health="on-track" /><HealthShape health="watch" /><HealthShape health="off-track" /><HealthShape health="none" /></>],
  ['Agent', <><AgentShape state="running" /><AgentShape state="idle" /><AgentShape state="failed" /></>],
  ['Person or team', <><PersonShape name="Riley" /><PersonShape name="Support team" team={5} /></>],
  ['Playbook or SOP', <><PlaybookShape runBy="system" /><PlaybookShape runBy="person" /></>],
  ['Work in flight', <><WorkShape /><WorkShape stalled /></>],
  ['Lines', <><LineShape kind="part-of" /><LineShape kind="hand-off" /><LineShape kind="runs" /></>],
]
const TONES: [PillTone, string][] = [
  ['neutral', 'Draft'], ['brand', 'In review'], ['good', 'Ready to publish'], ['warning', 'Stalled'],
  ['bad', 'Off track'], ['info', 'Data gate'], ['gate', 'Money gate'],
]
const ROWS = [
  { name: 'Welcome a customer', by: 'system' as const, mode: 'Autonomous', tone: 'good' as const, state: 'On track' },
  { name: 'Handle a refund', by: 'person' as const, mode: 'Interactive', tone: 'neutral' as const, state: 'Draft' },
]

const row = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 } as const
const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section style={{ marginBottom: 28 }}><h2 style={{ marginBottom: 12, fontSize: 17 }}>{title}</h2>{children}</section>
)

createRoot(document.getElementById('root')!).render(
  <MemoryRouter>
    <main style={{ height: '100%', overflow: 'auto', padding: '32px 48px 200px', background: 'var(--at-canvas)' }}>
      <PageHeader
        crumbs={[{ label: 'Demo System', to: '/', shape: <SystemShape color="#8B2BFF" size={12} /> }, { label: 'Support' }]}
        shape={<SubSystemShape progress={0.75} health="off-track" size={72}>60%</SubSystemShape>}
        title="Support"
        status={<Pill tone="bad">Off track</Pill>}
        subtitle="Answer every customer within a day"
        actions={<><Button variant="secondary">Ask Claude</Button><Button variant="primary">New draft</Button></>}
      />
      <Part title="Shapes">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
          {SHAPES.map(([name, shape]) => <div key={name} style={row}><span style={{ ...row, minWidth: 110 }}>{shape}</span>{name}</div>)}
        </div>
      </Part>
      <Part title="Pills and properties">
        <div style={{ ...row, marginBottom: 12 }}>{TONES.map(([tone, text]) => <Pill key={tone} tone={tone}>{text}</Pill>)}</div>
        <div style={row}><PropertyChip name="Run mode">Autonomous</PropertyChip><PropertyChip name="Status">Not yet graded</PropertyChip></div>
      </Part>
      <Part title="Table">
        <DataTable
          label="Playbooks"
          rows={ROWS}
          rowKey={r => r.name}
          empty="No playbooks yet"
          onOpen={() => {}}
          columns={[
            { key: 'name', header: 'Playbook', cell: r => <span style={{ ...row, gap: 8 }}><PlaybookShape runBy={r.by} /><b>{r.name}</b></span> },
            { key: 'mode', header: 'Run mode', cell: r => r.mode },
            { key: 'state', header: 'Status', cell: r => <Pill tone={r.tone}>{r.state}</Pill>, align: 'right' },
          ]}
        />
      </Part>
      <Part title="Hover card">
        <HoverCard
          trigger={<b>support-agent</b>}
          title="support-agent"
          shape={<AgentShape state="running" size={22} />}
          aside={<Pill tone="brand">Running</Pill>}
        >
          <span>Answer the inbox · step 3 of 5</span>
          <span>6 jobs · managed by Riley</span>
        </HoverCard>
      </Part>
    </main>
  </MemoryRouter>,
)

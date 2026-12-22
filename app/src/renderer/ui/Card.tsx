import type { ReactNode } from 'react'
import './page.css'

/** A page that scrolls, with everything on it in one column. */
export const Page = ({ children }: { children: ReactNode }) => <div className="page"><div className="page-inner">{children}</div></div>

/** One titled block on a page. `flush` lets a table reach its edges. */
export default function Card({ title, action, flush, children }: { title: string; action?: ReactNode; flush?: boolean; children: ReactNode }) {
  return (
    <section className={`card${flush ? ' flush' : ''}`} aria-label={title}>
      <div className="card-head"><h2>{title}</h2>{action}</div>
      {children}
    </section>
  )
}

export function Filters<T extends string>({ label, options, value, onChange }: {
  label: string; options: { value: T; label: ReactNode }[]; value: T; onChange: (value: T) => void
}) {
  return (
    <div className="filters" role="group" aria-label={label}>
      {options.map(o => (
        <button key={o.value} type="button" className="filter" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}

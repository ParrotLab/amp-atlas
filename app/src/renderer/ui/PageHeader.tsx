import { Fragment, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import './ui.css'

export interface Crumb { label: string; to?: string; shape?: ReactNode }

/** Where this page sits. The last crumb is the page itself. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="at-crumbs">
      {items.map((c, i) => {
        const here = i === items.length - 1
        return (
          <Fragment key={`${i}-${c.label}`}>
            {i > 0 && <span className="at-crumb-sep" aria-hidden="true">›</span>}
            {c.to && !here
              ? <Link to={c.to} className="at-crumb">{c.shape}{c.label}</Link>
              : <span className="at-crumb" aria-current={here ? 'page' : undefined}>{c.shape}{c.label}</span>}
          </Fragment>
        )
      })}
    </nav>
  )
}

interface PageHeaderProps {
  title: string
  subtitle?: ReactNode
  crumbs?: Crumb[]
  /** Large shape to the left of the title. */
  shape?: ReactNode
  /** Status pill beside the title. */
  status?: ReactNode
  /** Buttons on the right. */
  actions?: ReactNode
}

export default function PageHeader({ title, subtitle, crumbs, shape, status, actions }: PageHeaderProps) {
  return (
    <header className="at-page-header">
      {crumbs && <Breadcrumbs items={crumbs} />}
      <div className="at-page-header-row">
        {shape}
        <div className="at-page-header-text">
          <div className="at-page-header-title"><h1>{title}</h1>{status}</div>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {actions && <div className="at-page-header-actions">{actions}</div>}
      </div>
    </header>
  )
}

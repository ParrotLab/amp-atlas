import type { ReactNode } from 'react'

/** One property in a file, with the way to change it. */
export const Row = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <div className="prop-row">
    <div className="prop-row-label">{label}</div>
    <div className="prop-row-value">{children}{hint && <small>{hint}</small>}</div>
  </div>
)

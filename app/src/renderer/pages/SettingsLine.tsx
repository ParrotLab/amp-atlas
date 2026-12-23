import type { ReactNode } from 'react'

/** One setting: what it is, a short note, and what can be done with it. */
export default function SettingsLine({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="set-line">
      <span><b>{title}</b>{note && <small>{note}</small>}</span>
      {children}
    </div>
  )
}

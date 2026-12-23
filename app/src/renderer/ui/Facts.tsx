import type { ReactNode } from 'react'
import './page.css'

/** Names on the left and what they are on the right. Leaves out the ones with nothing to say. */
export default function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="facts">
      {items.filter(([, value]) => value !== null && value !== undefined && value !== false && value !== '').map(([name, value]) => (
        <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  )
}

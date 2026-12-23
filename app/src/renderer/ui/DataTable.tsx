import type { ReactNode } from 'react'
import './ui.css'

export interface Column<Row> {
  key: string
  header: string
  cell: (row: Row) => ReactNode
  align?: 'left' | 'right'
  width?: number | string
}

interface DataTableProps<Row> {
  /** What the table lists, for screen readers. */
  label: string
  columns: Column<Row>[]
  rows: Row[]
  rowKey: (row: Row) => string
  /** Shown instead of rows when there are none. */
  empty: ReactNode
  /** Makes each row open something, by click or with Enter. A link inside the row still goes where it says. */
  onOpen?: (row: Row) => void
}

export default function DataTable<Row>({ label, columns, rows, rowKey, empty, onOpen }: DataTableProps<Row>) {
  return (
    <table className="at-table" aria-label={label}>
      <thead>
        <tr>{columns.map(c => <th key={c.key} scope="col" style={{ width: c.width, textAlign: c.align }}>{c.header}</th>)}</tr>
      </thead>
      <tbody>
        {rows.length === 0 && <tr><td className="at-table-empty" colSpan={columns.length}>{empty}</td></tr>}
        {rows.map(row => (
          <tr
            key={rowKey(row)}
            className={onOpen && 'opens'}
            tabIndex={onOpen && 0}
            onClick={onOpen && (e => { if (!(e.target as Element).closest('a, button')) onOpen(row) })}
            onKeyDown={onOpen && (e => { if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(row) })}
          >
            {columns.map(c => <td key={c.key} style={{ textAlign: c.align }}>{c.cell(row)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

import clsx from 'clsx'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { Table } from 'lucide-react'

interface Column {
  key: string
  label: string
  format?: string
}

interface DataTableProps {
  title?: string
  columns: Column[]
  rows: Array<Record<string, unknown>>
  max_rows?: number
  className?: string
}

function formatCell(value: unknown, format?: string): string {
  if (value === null || value === undefined) return '--'

  switch (format) {
    case 'number':
      return typeof value === 'number' ? value.toLocaleString() : String(value)
    case 'date':
      try {
        return new Date(String(value)).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        })
      } catch {
        return String(value)
      }
    case 'datetime':
      try {
        return new Date(String(value)).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
      } catch {
        return String(value)
      }
    case 'duration':
      if (typeof value === 'number') {
        const h = Math.floor(value / 60)
        const m = value % 60
        return h > 0 ? `${h}h ${m}m` : `${m}m`
      }
      return String(value)
    case 'percentage':
      return typeof value === 'number' ? `${Math.round(value)}%` : String(value)
    default:
      return String(value)
  }
}

export function DataTable({
  title,
  columns,
  rows,
  max_rows,
  className,
}: DataTableProps) {
  const displayRows = max_rows ? rows.slice(0, max_rows) : rows

  return (
    <Card padding="none" className={clsx('flex flex-col overflow-hidden', className)}>
      {title && (
        <h3 className="text-sm font-medium text-zinc-300 px-5 pt-5 pb-3">
          {title}
        </h3>
      )}

      {rows.length === 0 ? (
        <div className="p-5">
          <EmptyState
            icon={<Table size={28} />}
            title="No data"
            description="No records to display."
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className="px-5 py-3 text-left text-xs font-medium text-zinc-500 uppercase tracking-wider"
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {displayRows.map((row, i) => (
                <tr
                  key={i}
                  className={clsx(
                    'border-b border-zinc-800/50 transition-colors duration-100',
                    'hover:bg-zinc-800/30',
                    i === displayRows.length - 1 && 'border-b-0',
                  )}
                >
                  {columns.map((col) => (
                    <td key={col.key} className="px-5 py-3 text-zinc-300 whitespace-nowrap">
                      {formatCell(row[col.key], col.format)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          {max_rows && rows.length > max_rows && (
            <div className="px-5 py-2.5 text-center border-t border-zinc-800/50">
              <span className="text-xs text-zinc-500">
                Showing {displayRows.length} of {rows.length} rows
              </span>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

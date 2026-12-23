import { useState, type ReactNode } from 'react'
import { ChartLine, Table2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

interface ChartCardProps {
  title: string
  description?: string
  /** The same data as the chart. */
  table: { columns: string[]; rows: ReactNode[][] }
  /** Shown when the table has no rows. */
  empty: ReactNode
  children: ReactNode
}

/** A chart with a table view of the same data. */
export function ChartCard({ title, description, table, empty, children }: ChartCardProps) {
  const [isTable, setIsTable] = useState(false)
  const isEmpty = table.rows.length === 0

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {!isEmpty && (
          <CardAction>
            <Button variant="ghost" size="sm" onClick={() => setIsTable(!isTable)}>
              {isTable ? <ChartLine /> : <Table2 />}
              {isTable ? 'Chart' : 'Table'}
              <span className="sr-only"> view of {title}</span>
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {isEmpty ? (
          <div className="text-muted-foreground">{empty}</div>
        ) : isTable ? (
          <div className="max-h-80 overflow-auto *:overflow-visible" tabIndex={0} role="region" aria-label={`${title} table`}>
            <Table>
              <TableHeader>
                <TableRow>
                  {table.columns.map((column) => (
                    <TableHead key={column}>{column}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {table.rows.map((row, i) => (
                  <TableRow key={i}>
                    {row.map((cell, j) => (
                      <TableCell key={j} className="tabular-nums">
                        {cell}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  )
}

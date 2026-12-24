import { Component, type ReactNode } from 'react'
import { CircleAlert } from 'lucide-react'
import { defaultProps } from '@/components/registry/default-layout'
import { registry } from '@/components/registry/registry'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { isComponentNode, isLayoutNode } from '@/lib/dashboard-layout'
import type { ComponentNode, LayoutNode } from '@/types'

/** Live props. A key is a component id or a component name. An id has priority. */
export type DashboardData = Record<string, Record<string, unknown> | undefined>

const gridColumns: Record<number, string> = {
  1: '',
  2: 'md:grid-cols-2',
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
}

function Problem({ children }: { children: ReactNode }) {
  return (
    <Alert>
      <CircleAlert />
      <AlertTitle>This part of the dashboard cannot be shown</AlertTitle>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  )
}

/** The agent writes the props, so a component can throw. */
class Boundary extends Component<{ id: string; children: ReactNode }, { hasFailed: boolean }> {
  state = { hasFailed: false }

  static getDerivedStateFromError() {
    return { hasFailed: true }
  }

  render() {
    if (!this.state.hasFailed) return this.props.children
    return <Problem>The data for "{this.props.id}" is not correct. Ask the coach to repair it, or reset the layout.</Problem>
  }
}

export function DynamicRenderer({ node, data }: { node: LayoutNode | ComponentNode; data: DashboardData }) {
  if (isLayoutNode(node)) return <Layout node={node} data={data} />
  if (!isComponentNode(node)) return null

  const Registered = registry[node.component]
  if (!Registered) return <Problem>There is no component with the name "{node.component}".</Problem>
  return (
    <Boundary key={JSON.stringify(node)} id={node.id}>
      <Registered {...defaultProps(node)} {...node.props} {...data[node.component]} {...data[node.id]} />
    </Boundary>
  )
}

function Layout({ node, data }: { node: LayoutNode; data: DashboardData }) {
  const children = node.children.map((child, i) => (
    <DynamicRenderer key={isComponentNode(child) ? child.id : i} node={child} data={data} />
  ))

  switch (node.type) {
    case 'tabs': {
      const labels = Array.isArray(node.props?.labels) ? node.props.labels : []
      return (
        <Tabs defaultValue="0">
          <TabsList className="max-w-full justify-start overflow-x-auto">
            {children.map((_, i) => (
              <TabsTrigger key={i} value={String(i)}>
                {labels[i] ? String(labels[i]) : `Tab ${i + 1}`}
              </TabsTrigger>
            ))}
          </TabsList>
          {children.map((child, i) => (
            <TabsContent key={i} value={String(i)}>
              {child}
            </TabsContent>
          ))}
        </Tabs>
      )
    }
    case 'grid': {
      const columns = Math.min(Number(node.props?.columns) || node.children.length, 4)
      return <div className={`grid gap-4 *:min-w-0 ${gridColumns[columns] ?? ''}`}>{children}</div>
    }
    case 'row':
      return <div className="grid gap-4 *:min-w-0 lg:auto-cols-fr lg:grid-flow-col">{children}</div>
    case 'split': {
      const [left, right] = String(node.props?.ratio ?? '2:1').split(':').map(Number)
      const columns = left > 0 && right > 0 ? `${left}fr ${right}fr` : '2fr 1fr'
      return (
        <div
          className="grid gap-4 *:min-w-0 lg:grid-cols-(--split)"
          style={{ '--split': columns } as React.CSSProperties}
        >
          {children}
        </div>
      )
    }
    default:
      return <div className="flex flex-col gap-4 *:min-w-0">{children}</div>
  }
}

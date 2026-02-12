import { useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { getComponent } from './registry'
import { AlertTriangle } from 'lucide-react'

// ---------------------------------------------------------------------------
// UI Schema Types (self-contained — no external imports)
// ---------------------------------------------------------------------------

interface UISchema {
  version: '1.0'
  mode: string
  layout: LayoutNode
  persistent_chat: boolean
}

interface LayoutNode {
  type: 'stack' | 'row' | 'tabs' | 'grid' | 'split'
  children: (ComponentNode | LayoutNode)[]
  props?: Record<string, unknown>
}

interface ComponentNode {
  id: string
  component: string
  props: Record<string, unknown>
  data_source?: {
    skill_id: string
    entity_type: string
    query: Record<string, unknown>
  }
}

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

function isUISchema(node: unknown): node is UISchema {
  return (
    typeof node === 'object' &&
    node !== null &&
    'version' in node &&
    'layout' in node
  )
}

function isComponentNode(node: LayoutNode | ComponentNode): node is ComponentNode {
  return 'component' in node
}

// ---------------------------------------------------------------------------
// Missing Component Placeholder
// ---------------------------------------------------------------------------

function MissingComponent({ name, id }: { name: string; id?: string }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3">
      <AlertTriangle size={16} className="text-amber-400 shrink-0" />
      <div className="text-sm">
        <span className="text-amber-300 font-medium">Unknown component: </span>
        <code className="text-amber-400/70 font-mono text-xs">{name}</code>
        {id && (
          <span className="text-zinc-500 text-xs ml-2">(id: {id})</span>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Layout Renderers
// ---------------------------------------------------------------------------

function renderChildren(
  children: (ComponentNode | LayoutNode)[],
  data?: Record<string, unknown>,
): { elements: ReactNode[]; hasVisible: boolean } {
  const elements: ReactNode[] = []
  let hasVisible = false
  for (let i = 0; i < children.length; i++) {
    const el = <DynamicRenderer key={getKey(children[i], i)} schema={children[i]} data={data} />
    elements.push(el)
    // Check if this child would render (has data or static content)
    const child = children[i]
    if (isComponentNode(child)) {
      const componentData = data?.[child.id]
      const hasData = componentData !== undefined && componentData !== null
      const hasStaticContent = Object.keys(child.props || {}).some(
        (k) => child.props[k] !== undefined && child.props[k] !== null && child.props[k] !== 0 && child.props[k] !== ''
      )
      if (hasData || hasStaticContent) hasVisible = true
    } else {
      // Layout nodes — assume visible (they'll self-collapse if empty)
      hasVisible = true
    }
  }
  return { elements, hasVisible }
}

function renderStack(
  node: LayoutNode,
  data?: Record<string, unknown>,
) {
  const gap = (node.props?.gap as string) || 'gap-4'
  const { elements, hasVisible } = renderChildren(node.children, data)
  if (!hasVisible) return null

  return (
    <div className={clsx('flex flex-col', gap)}>
      {elements}
    </div>
  )
}

function renderRow(
  node: LayoutNode,
  data?: Record<string, unknown>,
) {
  const gap = (node.props?.gap as string) || 'gap-4'
  const { elements, hasVisible } = renderChildren(node.children, data)
  if (!hasVisible) return null

  return (
    <div className={clsx('flex flex-col md:flex-row', gap)}>
      {node.children.map((child, i) => (
        <div key={getKey(child, i)} className="flex-1 min-w-0">
          <DynamicRenderer schema={child} data={data} />
        </div>
      ))}
    </div>
  )
}

function renderGrid(
  node: LayoutNode,
  data?: Record<string, unknown>,
) {
  const columns = (node.props?.columns as number) || node.children.length
  const gap = (node.props?.gap as string) || 'gap-4'
  const colClass =
    columns === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : columns === 3
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        : columns === 4
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
          : `grid-cols-1 sm:grid-cols-2 lg:grid-cols-${Math.min(columns, 6)}`

  const { elements, hasVisible } = renderChildren(node.children, data)
  if (!hasVisible) return null

  return (
    <div className={clsx('grid', colClass, gap)}>
      {elements}
    </div>
  )
}

function RenderTabs({
  node,
  data,
}: {
  node: LayoutNode
  data?: Record<string, unknown>
}) {
  const tabLabels =
    (node.props?.labels as string[]) ||
    node.children.map((_, i) => `Tab ${i + 1}`)

  const [activeIndex, setActiveIndex] = useState(0)

  return (
    <div className="flex flex-col">
      <div className="flex gap-1 border-b border-zinc-800 pb-px">
        {tabLabels.map((label, i) => (
          <button
            key={i}
            onClick={() => setActiveIndex(i)}
            className={clsx(
              'px-4 py-2.5 text-sm font-medium rounded-t-lg transition-colors duration-150',
              i === activeIndex
                ? 'text-daemon-400 bg-zinc-800/50 border-b-2 border-daemon-500 -mb-px'
                : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/30',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="pt-4">
        {node.children[activeIndex] && (
          <DynamicRenderer
            schema={node.children[activeIndex]}
            data={data}
          />
        )}
      </div>
    </div>
  )
}

function renderSplit(
  node: LayoutNode,
  data?: Record<string, unknown>,
) {
  const ratio = (node.props?.ratio as string) || '2:1'
  const [left, right] = ratio.split(':').map(Number)
  const total = left + right

  return (
    <div className="flex flex-col lg:flex-row gap-4">
      <div style={{ flex: left / total }}>
        {node.children[0] && (
          <DynamicRenderer schema={node.children[0]} data={data} />
        )}
      </div>
      <div style={{ flex: right / total }}>
        {node.children[1] && (
          <DynamicRenderer schema={node.children[1]} data={data} />
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getKey(node: LayoutNode | ComponentNode, index: number): string {
  if ('id' in node && node.id) return node.id
  return `node-${index}`
}

// ---------------------------------------------------------------------------
// Main Renderer
// ---------------------------------------------------------------------------

interface DynamicRendererProps {
  schema: UISchema | LayoutNode | ComponentNode
  data?: Record<string, unknown>
  className?: string
}

export function DynamicRenderer({
  schema,
  data,
  className,
}: DynamicRendererProps) {
  // Full UISchema — render the root layout
  if (isUISchema(schema)) {
    return (
      <div className={className}>
        <DynamicRenderer schema={schema.layout} data={data} />
      </div>
    )
  }

  // ComponentNode — look up in registry and render
  if (isComponentNode(schema)) {
    const Component = getComponent(schema.component)

    if (!Component) {
      return <MissingComponent name={schema.component} id={schema.id} />
    }

    // Merge schema props with any external data scoped to this component's id
    const componentData = data?.[schema.id]
    const hasData = componentData !== undefined && componentData !== null
    const hasStaticContent = Object.keys(schema.props || {}).some(
      (k) => schema.props[k] !== undefined && schema.props[k] !== null && schema.props[k] !== 0 && schema.props[k] !== ''
    )

    // If component has no data and no meaningful static props, don't render
    if (!hasData && !hasStaticContent) {
      return null
    }

    const mergedProps = {
      ...schema.props,
      ...(typeof componentData === 'object' && componentData !== null
        ? componentData
        : {}),
    }

    return (
      <div className="component-enter">
        <Component {...mergedProps} />
      </div>
    )
  }

  // LayoutNode — render based on type
  const layoutNode = schema as LayoutNode

  switch (layoutNode.type) {
    case 'stack':
      return renderStack(layoutNode, data)
    case 'row':
      return renderRow(layoutNode, data)
    case 'grid':
      return renderGrid(layoutNode, data)
    case 'tabs':
      return <RenderTabs node={layoutNode} data={data} />
    case 'split':
      return renderSplit(layoutNode, data)
    default:
      return (
        <div className="text-xs text-zinc-500">
          Unknown layout type: {(layoutNode as LayoutNode).type}
        </div>
      )
  }
}

// Re-export types for external use
export type { UISchema, LayoutNode, ComponentNode, DynamicRendererProps }

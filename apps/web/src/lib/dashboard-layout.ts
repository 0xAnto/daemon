import { useSyncExternalStore } from 'react'
import type { UIMutation } from '@daemon/shared'
import { defaultLayout } from '@/components/registry/default-layout'
import type { ComponentNode, LayoutNode, UISchema } from '@/types'

const STORAGE_KEY = 'dashboard-layout'

export function isLayoutNode(node: unknown): node is LayoutNode {
  return typeof node === 'object' && node !== null && 'children' in node && Array.isArray(node.children)
}

export function isComponentNode(node: unknown): node is ComponentNode {
  return typeof node === 'object' && node !== null && 'component' in node && typeof node.component === 'string'
}

function isSchema(value: unknown): value is UISchema {
  return typeof value === 'object' && value !== null && 'layout' in value && isLayoutNode(value.layout)
}

/** Runs `update` on the component with this id. A null result removes the component. */
function editComponent(
  layout: LayoutNode,
  id: string,
  update: (node: ComponentNode) => ComponentNode | null,
): LayoutNode {
  return {
    ...layout,
    children: layout.children
      .map((child) => {
        if (isLayoutNode(child)) return editComponent(child, id, update)
        return child.id === id ? update(child) : child
      })
      .filter((child) => child !== null),
  }
}

function mutate(schema: UISchema, mutation: UIMutation): UISchema {
  switch (mutation.action) {
    case 'set_schema':
      return isSchema(mutation.schema) ? mutation.schema : schema
    case 'update_component':
      return {
        ...schema,
        layout: editComponent(schema.layout, mutation.componentId, (node) => ({
          ...node,
          props: { ...node.props, ...mutation.props },
        })),
      }
    case 'remove_component':
      return { ...schema, layout: editComponent(schema.layout, mutation.componentId, () => null) }
    case 'set_mode':
      return { ...schema, mode: mutation.mode }
  }
}

function readStored(): UISchema {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    return isSchema(stored) ? stored : defaultLayout
  } catch {
    return defaultLayout
  }
}

let current = readStored()
const listeners = new Set<() => void>()

function setCurrent(schema: UISchema) {
  current = schema
  listeners.forEach((notify) => notify())
}

export function applyMutation(mutation: UIMutation) {
  setCurrent(mutate(current, mutation))
  localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
}

export function resetLayout() {
  localStorage.removeItem(STORAGE_KEY)
  setCurrent(defaultLayout)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function useDashboardLayout() {
  const schema = useSyncExternalStore(subscribe, () => current)
  return { schema, isChanged: schema !== defaultLayout }
}

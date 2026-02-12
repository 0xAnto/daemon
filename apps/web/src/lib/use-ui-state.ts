import { useState, useCallback, useEffect } from 'react'
import type { UIMutation, UISchema, LayoutNode, ComponentNode } from '@/types'

function isComponentNode(node: unknown): node is ComponentNode {
  return typeof node === 'object' && node !== null && 'component' in node
}

function isLayoutNode(node: unknown): node is LayoutNode {
  return typeof node === 'object' && node !== null && 'type' in node && 'children' in node
}

function updateComponentInTree(node: LayoutNode | ComponentNode, componentId: string, props: Record<string, unknown>): LayoutNode | ComponentNode {
  if (isComponentNode(node) && node.id === componentId) {
    return { ...node, props: { ...node.props, ...props } }
  }
  if (isLayoutNode(node)) {
    return {
      ...node,
      children: node.children.map(child => updateComponentInTree(child, componentId, props)),
    }
  }
  return node
}

function removeComponentFromTree(node: LayoutNode | ComponentNode, componentId: string): (LayoutNode | ComponentNode) | null {
  if (isComponentNode(node) && node.id === componentId) {
    return null
  }
  if (isLayoutNode(node)) {
    const filtered = node.children
      .map(child => removeComponentFromTree(child, componentId))
      .filter((child): child is LayoutNode | ComponentNode => child !== null)
    return { ...node, children: filtered }
  }
  return node
}

export function useUIState(initialSchema: UISchema | null) {
  const [schema, setSchema] = useState<UISchema | null>(initialSchema)

  useEffect(() => {
    if (initialSchema && !schema) {
      setSchema(initialSchema)
    }
  }, [initialSchema])

  const applyMutation = useCallback((mutation: UIMutation) => {
    setSchema(prev => {
      if (!prev) return prev

      switch (mutation.action) {
        case 'set_schema':
          return mutation.schema as unknown as UISchema

        case 'update_component':
          return {
            ...prev,
            layout: updateComponentInTree(prev.layout, mutation.componentId, mutation.props) as LayoutNode,
          }

        case 'remove_component': {
          const result = removeComponentFromTree(prev.layout, mutation.componentId)
          if (!result || !isLayoutNode(result)) return prev
          return { ...prev, layout: result }
        }

        case 'set_mode':
          return { ...prev, mode: mutation.mode }

        default:
          return prev
      }
    })
  }, [])

  // Listen for ui-mutation custom events dispatched from use-chat
  useEffect(() => {
    const handler = (e: Event) => {
      const mutation = (e as CustomEvent<UIMutation>).detail
      applyMutation(mutation)
    }
    window.addEventListener('ui-mutation', handler)
    return () => window.removeEventListener('ui-mutation', handler)
  }, [applyMutation])

  return { schema, applyMutation, setSchema }
}

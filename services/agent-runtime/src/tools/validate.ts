// Dependency-free JSON-Schema argument validator for tool calls.
// The LLM declares constraints on every tool; without this check the executor passes any input through.

interface Schema {
  type?: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object'
  enum?: unknown[]
  minimum?: number
  maximum?: number
  minLength?: number
  maxLength?: number
  minItems?: number
  items?: Schema
  properties?: Record<string, Schema>
  required?: string[]
}

/** Returns a human-readable error string the model can act on, or null if valid. */
export function validateArgs(schema: unknown, params: unknown): string | null {
  const s = schema as Schema | undefined
  if (!s || s.type !== 'object' || !s.properties) return null // nothing to enforce

  if (typeof params !== 'object' || params === null || Array.isArray(params)) {
    return 'Arguments must be a JSON object.'
  }
  return checkProperties(s, params as Record<string, unknown>, '')
}

function checkProperties(schema: Schema, value: Record<string, unknown>, prefix: string): string | null {
  for (const key of schema.required ?? []) {
    if (value[key] === undefined || value[key] === null) {
      return `Missing required parameter: "${prefix}${key}".`
    }
  }
  for (const [key, child] of Object.entries(schema.properties ?? {})) {
    if (value[key] === undefined || value[key] === null) continue // optional & absent
    const error = check(child, value[key], `${prefix}${key}`)
    if (error) return error
  }
  return null
}

function check(s: Schema, val: unknown, path: string): string | null {
  if (s.enum && !s.enum.includes(val)) {
    return `Invalid value for ${path}: ${JSON.stringify(val)}. Must be one of: ${s.enum
      .map((e) => JSON.stringify(e))
      .join(', ')}.`
  }

  switch (s.type) {
    case 'number':
    case 'integer':
      if (typeof val !== 'number' || Number.isNaN(val)) return `${path} must be a number.`
      if (s.type === 'integer' && !Number.isInteger(val)) return `${path} must be a whole number.`
      if (s.minimum !== undefined && val < s.minimum) return `${path} must be at least ${s.minimum}.`
      if (s.maximum !== undefined && val > s.maximum) return `${path} must be at most ${s.maximum}.`
      break
    case 'string':
      if (typeof val !== 'string') return `${path} must be a string.`
      if (s.minLength !== undefined && val.length < s.minLength) return `${path} must be at least ${s.minLength} characters.`
      if (s.maxLength !== undefined && val.length > s.maxLength) return `${path} must be at most ${s.maxLength} characters.`
      break
    case 'boolean':
      if (typeof val !== 'boolean') return `${path} must be true or false.`
      break
    case 'array':
      if (!Array.isArray(val)) return `${path} must be an array.`
      if (s.minItems !== undefined && val.length < s.minItems) return `${path} must have at least ${s.minItems} item(s).`
      if (s.items) {
        for (const [i, item] of val.entries()) {
          const error = check(s.items, item, `${path}[${i}]`)
          if (error) return error
        }
      }
      break
    case 'object':
      if (typeof val !== 'object' || val === null || Array.isArray(val)) return `${path} must be an object.`
      return checkProperties(s, val as Record<string, unknown>, `${path}.`)
  }
  return null
}

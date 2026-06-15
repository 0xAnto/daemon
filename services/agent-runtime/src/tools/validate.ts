// Dependency-free JSON-Schema argument validator for tool calls.
// The LLM declares constraints (required/enum/min/max/maxLength) on every tool;
// without this they're decorative — the executor would pass any garbage through.
// Validates only the top level (enough to catch bad model output); nested
// arrays/objects are checked for shape, not recursed.

interface PropSchema {
  type?: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object'
  enum?: unknown[]
  minimum?: number
  maximum?: number
  minLength?: number
  maxLength?: number
}

interface ObjectSchema {
  type?: string
  properties?: Record<string, PropSchema>
  required?: string[]
}

/** Returns a human-readable error string the model can act on, or null if valid. */
export function validateArgs(schema: unknown, params: unknown): string | null {
  const s = schema as ObjectSchema | undefined
  if (!s || s.type !== 'object' || !s.properties) return null // nothing to enforce

  if (typeof params !== 'object' || params === null || Array.isArray(params)) {
    return 'Arguments must be a JSON object.'
  }
  const p = params as Record<string, unknown>

  for (const key of s.required ?? []) {
    if (p[key] === undefined || p[key] === null) {
      return `Missing required parameter: "${key}".`
    }
  }

  for (const [key, ps] of Object.entries(s.properties)) {
    const val = p[key]
    if (val === undefined || val === null) continue // optional & absent

    if (ps.enum && !ps.enum.includes(val)) {
      return `Invalid value for "${key}": ${JSON.stringify(val)}. Must be one of: ${ps.enum
        .map((e) => JSON.stringify(e))
        .join(', ')}.`
    }

    switch (ps.type) {
      case 'number':
      case 'integer':
        if (typeof val !== 'number' || Number.isNaN(val)) return `"${key}" must be a number.`
        if (ps.type === 'integer' && !Number.isInteger(val)) return `"${key}" must be a whole number.`
        if (ps.minimum !== undefined && val < ps.minimum) return `"${key}" must be at least ${ps.minimum}.`
        if (ps.maximum !== undefined && val > ps.maximum) return `"${key}" must be at most ${ps.maximum}.`
        break
      case 'string':
        if (typeof val !== 'string') return `"${key}" must be a string.`
        if (ps.minLength !== undefined && val.length < ps.minLength) return `"${key}" must be at least ${ps.minLength} characters.`
        if (ps.maxLength !== undefined && val.length > ps.maxLength) return `"${key}" must be at most ${ps.maxLength} characters.`
        break
      case 'boolean':
        if (typeof val !== 'boolean') return `"${key}" must be true or false.`
        break
      case 'array':
        if (!Array.isArray(val)) return `"${key}" must be an array.`
        break
      case 'object':
        if (typeof val !== 'object' || Array.isArray(val)) return `"${key}" must be an object.`
        break
    }
  }
  return null
}

// ── self-check: `bun services/agent-runtime/src/tools/validate.ts` ──
if (import.meta.main) {
  const assert = (cond: boolean, msg: string) => {
    if (!cond) throw new Error(`FAIL: ${msg}`)
  }
  const schema = {
    type: 'object',
    properties: {
      type: { type: 'string', enum: ['run', 'strength'] },
      duration_min: { type: 'number', minimum: 1, maximum: 480 },
      notes: { type: 'string', maxLength: 5 },
      tags: { type: 'array' },
    },
    required: ['type', 'duration_min'],
  }
  assert(validateArgs(schema, { type: 'run', duration_min: 30 }) === null, 'valid args pass')
  assert(validateArgs(schema, { duration_min: 30 })!.includes('type'), 'missing required caught')
  assert(validateArgs(schema, { type: 'yoga', duration_min: 30 })!.includes('one of'), 'bad enum caught')
  assert(validateArgs(schema, { type: 'run', duration_min: 0 })!.includes('at least'), 'min bound caught')
  assert(validateArgs(schema, { type: 'run', duration_min: 999 })!.includes('at most'), 'max bound caught')
  assert(validateArgs(schema, { type: 'run', duration_min: 30, notes: 'too long' })!.includes('characters'), 'maxLength caught')
  assert(validateArgs(schema, { type: 'run', duration_min: '30' })!.includes('number'), 'wrong type caught')
  assert(validateArgs(schema, { type: 'run', duration_min: 30, tags: 'x' })!.includes('array'), 'array shape caught')
  assert(validateArgs(undefined, { anything: true }) === null, 'no schema = no-op')
  console.log('validate.ts: all checks passed ✓')
}

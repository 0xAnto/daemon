import { describe, expect, test } from 'bun:test'
import { validateArgs } from '../services/agent-runtime/src/tools/validate'

const schema = {
  type: 'object',
  properties: {
    type: { type: 'string', enum: ['run', 'strength'] },
    duration_min: { type: 'number', minimum: 1, maximum: 480 },
    notes: { type: 'string', maxLength: 5 },
    exercises: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          sets: {
            type: 'array',
            minItems: 1,
            items: { type: 'object', properties: { reps: { type: 'integer', minimum: 1 } }, required: ['reps'] },
          },
        },
        required: ['name', 'sets'],
      },
    },
  },
  required: ['type'],
}

const sets = (...list: unknown[]) => ({ type: 'strength', exercises: [{ name: 'Squat', sets: list }] })

describe('validateArgs', () => {
  test('accepts valid nested arguments', () => {
    expect(validateArgs(schema, sets({ reps: 5 }, { reps: 3 }))).toBeNull()
  })

  test.each([
    [{}, 'Missing required parameter: "type".'],
    [{ type: 'yoga' }, 'Must be one of'],
    [{ type: 'run', duration_min: 0 }, 'duration_min must be at least 1.'],
    [{ type: 'run', duration_min: 999 }, 'duration_min must be at most 480.'],
    [{ type: 'run', duration_min: '30' }, 'duration_min must be a number.'],
    [{ type: 'run', notes: 'too long' }, 'notes must be at most 5 characters.'],
    [{ type: 'run', exercises: 'squat' }, 'exercises must be an array.'],
    [{ type: 'strength', exercises: ['squat'] }, 'exercises[0] must be an object.'],
    [sets({ reps: 5 }, { reps: 0 }), 'exercises[0].sets[1].reps must be at least 1.'],
    [sets({}), 'Missing required parameter: "exercises[0].sets[0].reps".'],
    [sets(), 'exercises[0].sets must have at least 1 item(s).'],
    [sets(null), 'exercises[0].sets[0] must be an object.'],
  ])('rejects %j', (args, message) => {
    expect(validateArgs(schema, args)).toContain(message)
  })
})

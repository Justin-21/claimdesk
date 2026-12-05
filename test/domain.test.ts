import assert from 'node:assert/strict'
import { test } from 'node:test'
import { authorizeReview, evaluate, route, validateDefinition, type Definition } from '../src/domain'
import { permits, scope } from '../src/access'

const definition: Definition = {
  limit: 20000, documents: [],
  fields: [
    { key: 'has_loss', label: 'Loss', type: 'checkbox' },
    { key: 'loss', label: 'Loss amount', type: 'number', min: 1, visibleWhen: { field: 'has_loss', op: 'eq', value: true }, required: true },
    { key: 'total', label: 'Total', type: 'calculated', sum: ['loss'] },
    { key: 'rows', label: 'Entries', type: 'group', fields: [{ key: 'date', label: 'Date', type: 'date', required: true }] }
  ],
  stages: [
    { id: 'first', label: 'Intake', role: 'officer', hours: 24 },
    { id: 'extra', label: 'Additional review', role: 'reviewer', hours: 12, when: { field: 'claim_amount', op: 'gt', value: 10000 } }
  ]
}
test('each tenant uses an organization filter and customers are narrowed to ownership', () => {
  assert.deepEqual(scope({ orgId: 'a', role: 'reviewer', id: '1' }), { orgId: 'a' })
  assert.deepEqual(scope({ orgId: 'b', role: 'customer', id: '2' }), { orgId: 'b', customerId: '2' })
  assert(!permits('customer', ['admin']))
  assert(!permits('super', ['admin', 'officer', 'reviewer', 'customer']))
})
test('conditional visibility removes hidden fields and server recomputes calculated data', () => {
  validateDefinition(definition)
  const hidden = evaluate(definition.fields, { has_loss: false, loss: 999, total: 999 })
  assert.deepEqual(hidden.answers, { has_loss: false, total: 0 })
  assert(!hidden.visible.includes('loss'))
  const visible = evaluate(definition.fields, { has_loss: true, loss: 10, total: 999 })
  assert.equal(visible.answers.total, 10)
  assert.deepEqual(evaluate(definition.fields, { has_loss: true }).errors, { loss: 'Required' })
})
test('invalid number and nested calendar date are rejected', () => {
  const { errors } = evaluate(definition.fields, { has_loss: true, loss: '1000', rows: [{ date: '2026-02-30' }] })
  assert.deepEqual(errors, { loss: 'Invalid value', 'rows.0.date': 'Invalid value' })
})
test('forward and circular references are rejected when defining a form', () => {
  const cycle = structuredClone(definition)
  cycle.fields[0].visibleWhen = { field: 'loss', op: 'present' }
  assert.throws(() => validateDefinition(cycle), /available field/)
  const badCalculation = structuredClone(definition)
  badCalculation.fields[2].sum = ['total']
  assert.throws(() => validateDefinition(badCalculation), /earlier numeric/)
})
test('only matching pending review roles can decide and amount thresholds affect routing', () => {
  assert.deepEqual(route(definition, { claim_amount: 10000 }).map(stage => stage.id), ['first'])
  assert.deepEqual(route(definition, { claim_amount: 10001 }).map(stage => stage.id), ['first', 'extra'])
  assert(authorizeReview('pending', 'officer', 'officer'))
  for (const role of ['reviewer', 'customer', 'admin', 'super'] as const) assert(!authorizeReview('pending', 'officer', role))
  assert(!authorizeReview('information', 'officer', 'officer'))
})

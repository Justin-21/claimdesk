import { Router } from 'express'
import { actorOf, allow } from '../auth'
import { check, evaluate, route, type Field, type Answers } from '../domain'
import { fail, objectId, shape } from '../http'
import { change, definitionOf, due, event, getClaim, timestamp } from '../services/claims'
import { decideClaim } from '../services/workflow'
import { claims, products, type Claim } from '../store'

export const claimRoutes = Router()

claimRoutes.post('/claims', allow('customer'), async (req, res) => {
  const actor = actorOf(req)
  const product = await products.findOne({
    _id: objectId(req.body.productId),
    orgId: actor.orgId,
    published: { $exists: true },
  })
  if (!product) return fail(404, 'Product unavailable')
  const result = await claims.insertOne({
    orgId: actor.orgId,
    customerId: actor._id.toHexString(),
    productId: product._id.toHexString(),
    productName: product.name,
    status: 'draft',
    amount: 0,
    answers: {},
    evidence: [],
    revision: 0,
    createdAt: timestamp(),
    events: [event(actor, 'draft created')],
  })
  res.status(201).json({ id: result.insertedId })
})
claimRoutes.get('/claims/:id', async (req, res) => {
  const claim = await getClaim(req)
  res.json({ ...claim, ...(await definitionOf(claim)) })
})
function validateFiles(fields: Field[], answers: Answers, ids: Set<string>, prefix = '') {
  const errors: Record<string, string> = {}
  for (const field of fields) {
    const value = answers[field.key]
    if (field.type === 'file' && typeof value === 'string' && !ids.has(value))
      errors[prefix + field.key] = 'Select evidence uploaded to this claim'
    if (field.type === 'group' && Array.isArray(value))
      value.forEach((row, index) =>
        Object.assign(
          errors,
          validateFiles(
            field.fields ?? [],
            row as Answers,
            ids,
            prefix + field.key + '.' + index + '.'
          )
        )
      )
  }
  return errors
}
claimRoutes.put('/claims/:id', allow('customer'), async (req, res) => {
  const actor = actorOf(req)
  const claim = await getClaim(req)
  if (!['draft', 'information'].includes(claim.status))
    return fail(409, 'Claim cannot be edited in this status')
  const { amount, answers, submit, revision, version: expectedVersion } = req.body
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || !shape(answers))
    return fail(422, 'Enter a valid amount and claim answers')
  const { definition, version } = await definitionOf(claim)
  if (expectedVersion !== version)
    return fail(409, 'The published form changed. Reload to review the latest version.')
  const result = evaluate(definition.fields, answers)
  const statuses = new Set(
    claim.evidence
      .filter((evidence) => evidence.status !== 'rejected')
      .map((evidence) => evidence.id)
  )
  const values = { ...result.answers, claim_amount: amount, insurance_type: claim.productName }
  const requirements = [
    ...definition.documents,
    ...(definition.documentRules ?? [])
      .filter((rule) => check(rule.when, values))
      .map((rule) => rule.document),
  ]
  const errors = { ...result.errors, ...validateFiles(definition.fields, result.answers, statuses) }
  if (submit) {
    if (amount <= 0 || amount > definition.limit)
      errors.claim_amount = 'Amount must be positive and within the coverage limit'
    if (!check(definition.eligibility, values))
      errors.eligibility = 'This claim does not meet the eligibility rule'
    for (const label of requirements)
      if (!claim.evidence.some((evidence) => evidence.label === label && statuses.has(evidence.id)))
        errors['document: ' + label] = 'Upload this document'
    if (Object.keys(errors).length)
      return res.status(422).json({ message: 'Review the highlighted requirements', errors })
  }
  // Re-evaluate against the pinned workflow and restart review on resubmission.
  const stages = route(definition, values)
  const stage = 0
  const patch: Partial<Claim> = { amount, answers: submit ? result.answers : (answers as Answers) }
  if (submit)
    Object.assign(patch, {
      status: 'pending',
      snapshot: definition,
      version,
      stages,
      stage,
      submittedAt: claim.submittedAt ?? timestamp(),
      deadline: due(stages[0].hours),
    })
  const changedFields = [
    ...new Set([...Object.keys(claim.answers), ...Object.keys(patch.answers!)]),
  ].filter((key) => JSON.stringify(claim.answers[key]) !== JSON.stringify(patch.answers![key]))
  res.json(
    await change(
      claim,
      patch,
      event(actor, submit ? 'submitted' : 'answers saved', {
        changedFields,
        amountChanged: amount !== claim.amount,
        assignedStage: submit ? stages[stage].label : undefined,
      }),
      revision
    )
  )
})
claimRoutes.post('/claims/:id/decision', allow('officer', 'reviewer'), async (req, res) => {
  res.json(await decideClaim(await getClaim(req), actorOf(req), req.body))
})

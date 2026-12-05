import type { ObjectId } from 'mongodb'
import { canReviewStage, requiredDocuments } from '../domain'
import { commentOf, fail } from '../http'
import { claims, type Actor, type Claim } from '../store'
import { change, due, event, timestamp } from './claims'

type DecisionInput = {
  action?: string
  note?: unknown
  approvedAmount?: unknown
  revision?: unknown
}

export async function decideClaim(
  claim: Claim & { _id: ObjectId },
  actor: Actor,
  input: DecisionInput
) {
  const stage = claim.stages?.[claim.stage ?? 0]
  if (!canReviewStage(claim.status, stage, actor))
    return fail(403, 'This claim is assigned to a different queue')
  const action = input.action
  const note = commentOf(input.note)
  if (
    !action ||
    !['approve', 'reject', 'information'].includes(action) ||
    (action !== 'approve' && !note)
  )
    return fail(422, 'Choose an action and provide a reason when returning or rejecting')
  if (action === 'reject' && stage?.allowReject === false)
    return fail(422, 'This stage does not allow rejection')
  if (action === 'approve' && stage?.requiresVerifiedEvidence && claim.snapshot) {
    const required = requiredDocuments(claim.snapshot, {
      ...claim.answers,
      claim_amount: claim.amount,
      insurance_type: claim.productName,
    })
    const verified = new Set(
      claim.evidence.filter((file) => file.status === 'verified').map((file) => file.label)
    )
    if (!verified.size || required.some((label) => !verified.has(label)))
      return fail(422, 'Verify the required evidence before forwarding or approving this claim')
  }
  const nextIndex = (claim.stage ?? 0) + 1
  const next = claim.stages?.[nextIndex]
  const closedAt = timestamp()
  const processingMs = closedAt.getTime() - (claim.submittedAt ?? claim.createdAt).getTime()
  let patch: Partial<Claim>
  let label: string
  if (action === 'information') {
    patch = { status: 'information' }
    label = 'information requested'
  } else if (action === 'reject') {
    patch = { status: 'rejected', closedAt, processingMs }
    label = 'rejected'
  } else if (next) {
    patch = { stage: nextIndex, deadline: due(next.hours) }
    label = 'forwarded'
  } else {
    const approvedAmount = input.approvedAmount ?? claim.amount
    if (
      typeof approvedAmount !== 'number' ||
      !Number.isFinite(approvedAmount) ||
      approvedAmount < 0 ||
      approvedAmount > claim.amount
    )
      return fail(422, 'Approved amount must be between zero and the requested amount')
    patch = { status: 'approved', closedAt, processingMs, approvedAmount }
    label = 'approved'
  }
  return change(
    claim,
    patch,
    event(actor, label, { note, stage: stage?.label, next: next?.label }),
    input.revision
  )
}

export async function escalate() {
  const overdue = claims.find({ status: 'pending', deadline: { $lte: timestamp() } })
  for await (const claim of overdue) {
    const index = claim.stage ?? 0
    const stage = claim.stages?.[index]
    if (!stage?.escalateTo || stage.role === stage.escalateTo) continue
    await claims.updateOne(
      { _id: claim._id, orgId: claim.orgId, revision: claim.revision },
      {
        $set: {
          ['stages.' + index + '.role']: stage.escalateTo,
          ['stages.' + index + '.seniorOnly']: false,
          deadline: due(stage.hours),
        },
        $inc: { revision: 1 },
        $push: {
          events: {
            at: timestamp(),
            actor: 'System',
            action: 'escalated',
            details: { stage: stage.label, next: stage.escalateTo },
          },
        },
      }
    )
  }
}

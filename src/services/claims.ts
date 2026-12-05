import type { Request } from 'express'
import type { ObjectId } from 'mongodb'
import { scope } from '../access'
import { actorOf } from '../auth'
import { fail, objectId } from '../http'
import { claims, products, type Actor, type Claim, type Event } from '../store'

export const claimScope = (actor: Actor) => scope({ ...actor, id: actor._id.toHexString() })
export const timestamp = () => new Date()
export const event = (actor: Actor, action: string, details?: unknown): Event => ({
  actor: actor.name,
  at: timestamp(),
  action,
  details,
})
export const due = (hours: number) => new Date(Date.now() + hours * 3_600_000)

export async function getClaim(req: Request) {
  const claim = await claims.findOne({ _id: objectId(req.params.id), ...claimScope(actorOf(req)) })
  return claim ?? fail(404, 'Claim not found')
}
export async function definitionOf(claim: Claim) {
  if (claim.snapshot) return { definition: claim.snapshot, version: claim.version! }
  const product = await products.findOne({ _id: objectId(claim.productId), orgId: claim.orgId })
  if (!product?.published) return fail(409, 'Published definition unavailable')
  return { definition: product.published, version: product.version }
}
export async function change(
  claim: Claim & { _id: ObjectId },
  patch: Partial<Claim>,
  entry: Event,
  revision: unknown
) {
  if (revision !== claim.revision) return fail(409, 'Claim changed. Reload and retry.')
  const updated = await claims.findOneAndUpdate(
    { _id: claim._id, orgId: claim.orgId, revision: claim.revision },
    { $set: patch, $inc: { revision: 1 }, $push: { events: entry } },
    { returnDocument: 'after' }
  )
  return updated ?? fail(409, 'Claim changed. Reload and retry.')
}

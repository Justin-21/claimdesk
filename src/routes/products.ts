import { Router } from 'express'
import { actorOf, allow } from '../auth'
import { validateDefinition } from '../domain'
import { commentOf, fail, objectId } from '../http'
import { products } from '../store'

export const productRoutes = Router()

productRoutes.get('/products', async (req, res) => {
  const { orgId, role } = actorOf(req)
  res.json(
    await products
      .find(role === 'admin' ? { orgId } : { orgId, published: { $exists: true } }, {
        projection: role === 'admin' ? {} : { draft: 0 },
      })
      .sort({ name: 1 })
      .toArray()
  )
})
productRoutes.post('/products', allow('admin'), async (req, res) => {
  const name = commentOf(req.body.name).slice(0, 100)
  if (!name) return fail(400, 'Enter a product name')
  const result = await products.insertOne({
    orgId: actorOf(req).orgId,
    name,
    revision: 0,
    version: 0,
    draft: {
      fields: [],
      documents: [],
      limit: 10000,
      stages: [{ id: 'review', label: 'Review', role: 'reviewer', hours: 48 }],
    },
  })
  res.status(201).json({ id: result.insertedId })
})
productRoutes.put('/products/:id', allow('admin'), async (req, res) => {
  const { draft, revision } = req.body
  if (!Number.isSafeInteger(revision) || revision < 0)
    return fail(422, 'A valid product revision is required')
  try {
    validateDefinition(draft)
  } catch (error) {
    return fail(422, (error as Error).message)
  }
  const updated = await products.findOneAndUpdate(
    { _id: objectId(req.params.id), orgId: actorOf(req).orgId, revision },
    { $set: { draft }, $inc: { revision: 1 } },
    { returnDocument: 'after' }
  )
  if (!updated) return fail(409, 'Product unavailable or changed. Reload and retry.')
  res.json(updated)
})
productRoutes.post('/products/:id/publish', allow('admin'), async (req, res) => {
  const { revision } = req.body
  if (!Number.isSafeInteger(revision) || revision < 0)
    return fail(422, 'A valid product revision is required')
  const filter = { _id: objectId(req.params.id), orgId: actorOf(req).orgId, revision }
  const product = await products.findOne(filter)
  if (!product) return fail(409, 'Product unavailable or changed. Reload and retry.')
  const updated = await products.findOneAndUpdate(
    filter,
    {
      $set: { published: product.draft },
      $inc: { version: 1, revision: 1 },
    },
    { returnDocument: 'after' }
  )
  if (!updated) return fail(409, 'Product changed. Reload and retry.')
  res.json(updated)
})

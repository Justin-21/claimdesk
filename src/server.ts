import express, { type Request, type Response, type NextFunction } from 'express'
import multer from 'multer'
import { createHash, randomBytes } from 'node:crypto'
import { ObjectId } from 'mongodb'
import { authorizeReview, check, evaluate, route, validateDefinition, type Role, type Field, type Answers } from './domain'
import { claims, client, files, indexes, orgs, products, sessions, users, verifyPassword, type Actor, type Claim, type Event } from './store'
import { permits, scope } from './access'

const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '256kb' }))
app.use('/api', (_req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  next()
})
const api = express.Router()
app.use('/api', api)
type Authed = Request & { actor: Actor }
const fail = (status: number, message: string): never => { throw Object.assign(new Error(message), { status }) }
function objectId(value: unknown): ObjectId {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) return fail(404, 'Not found')
  return new ObjectId(value)
}
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const tokenOf = (req: Request) => req.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
const actorOf = (req: Request) => (req as Authed).actor
const claimScope = (actor: Actor) => scope({ ...actor, id: actor._id.toHexString() })
const timestamp = () => new Date()
const event = (actor: Actor, action: string, details?: unknown): Event => ({ actor: actor.name, at: timestamp(), action, details })
const due = (hours: number) => new Date(Date.now() + hours * 3_600_000)
const shape = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const commentOf = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 2000) : ''
const allow = (...roles: Role[]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!permits(actorOf(req).role, roles)) return fail(403, 'Permission denied')
  next()
}

api.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {}
  if (typeof email !== 'string' || typeof password !== 'string' || password.length > 128) return fail(400, 'Enter an email and password')
  const user = await users.findOne({ email: email.trim().toLowerCase() })
  if (!user || !verifyPassword(password, user.password)) return fail(401, 'Invalid email or password')
  const token = randomBytes(32).toString('hex')
  await sessions.insertOne({ digest: digest(token), userId: user._id, expires: new Date(Date.now() + 8 * 3_600_000) })
  res.json({ token })
})
api.use(async (req, _res, next) => {
  const token = tokenOf(req)
  const session = token && await sessions.findOne({ digest: digest(token), expires: { $gt: timestamp() } })
  const actor = session && await users.findOne({ _id: session.userId }, { projection: { password: 0 } })
  if (!actor) return fail(401, 'Sign in to continue')
  ;(req as Authed).actor = actor
  next()
})
api.get('/me', async (req, res) => {
  const actor = actorOf(req)
  const { password: _password, ...safe } = actor as Actor & { password?: string }
  const org = actor.orgId ? await orgs.findOne({ _id: objectId(actor.orgId) }) : null
  res.json({ ...safe, organization: org?.name })
})
api.post('/logout', async (req, res) => {
  await sessions.deleteOne({ digest: digest(tokenOf(req)!) })
  res.sendStatus(204)
})
api.get('/organizations', allow('super'), async (_req, res) => {
  res.json(await orgs.find().sort({ name: 1 }).toArray())
})
api.use(allow('admin', 'officer', 'reviewer', 'customer'))

api.get('/products', async (req, res) => {
  const { orgId, role } = actorOf(req)
  res.json(await products.find(role === 'admin' ? { orgId } : { orgId, published: { $exists: true } },
    { projection: role === 'admin' ? {} : { draft: 0 } }).sort({ name: 1 }).toArray())
})
api.post('/products', allow('admin'), async (req, res) => {
  const name = commentOf(req.body.name).slice(0, 100)
  if (!name) return fail(400, 'Enter a product name')
  const result = await products.insertOne({ orgId: actorOf(req).orgId, name, revision: 0, version: 0, draft: {
    fields: [], documents: [], limit: 10000, stages: [{ id: 'review', label: 'Review', role: 'reviewer', hours: 48 }]
  } })
  res.status(201).json({ id: result.insertedId })
})
api.put('/products/:id', allow('admin'), async (req, res) => {
  const { draft, revision } = req.body
  if (!Number.isSafeInteger(revision) || revision < 0) return fail(422, 'A valid product revision is required')
  try { validateDefinition(draft) } catch (error) { return fail(422, (error as Error).message) }
  const updated = await products.findOneAndUpdate({ _id: objectId(req.params.id), orgId: actorOf(req).orgId, revision },
    { $set: { draft }, $inc: { revision: 1 } }, { returnDocument: 'after' })
  if (!updated) return fail(409, 'Product unavailable or changed. Reload and retry.')
  res.json(updated)
})
api.post('/products/:id/publish', allow('admin'), async (req, res) => {
  const { revision } = req.body
  if (!Number.isSafeInteger(revision) || revision < 0) return fail(422, 'A valid product revision is required')
  const filter = { _id: objectId(req.params.id), orgId: actorOf(req).orgId, revision }
  const product = await products.findOne(filter)
  if (!product) return fail(409, 'Product unavailable or changed. Reload and retry.')
  const updated = await products.findOneAndUpdate(filter, {
    $set: { published: product.draft }, $inc: { version: 1, revision: 1 }
  }, { returnDocument: 'after' })
  if (!updated) return fail(409, 'Product changed. Reload and retry.')
  res.json(updated)
})
function filters(req: Request) {
  const query: import('mongodb').Filter<Claim> = claimScope(actorOf(req))
  const { status, product, from, to, q } = req.query
  if (typeof status === 'string' && ['draft', 'pending', 'information', 'approved', 'rejected'].includes(status)) query.status = status as Claim['status']
  if (typeof product === 'string' && product) query.productId = product
  const start = typeof from === 'string' && Number.isFinite(Date.parse(from)) ? new Date(from) : undefined
  const end = typeof to === 'string' && Number.isFinite(Date.parse(to)) ? new Date(Date.parse(to) + 86_400_000) : undefined
  if (start || end) query.createdAt = { ...(start && { $gte: start }), ...(end && { $lt: end }) }
  if (typeof q === 'string' && q.trim()) {
    const search = q.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    query.$or = [{ productName: { $regex: search, $options: 'i' } }]
    if (/^[a-f\d]{24}$/i.test(q.trim())) query.$or.push({ _id: new ObjectId(q.trim()) })
  }
  return query
}
const numberParam = (value: unknown, fallback: number, max: number) => Math.min(max, Math.max(1, Math.trunc(Number(value)) || fallback))
api.get('/claims', async (req, res) => {
  const filter = filters(req)
  const page = numberParam(req.query.page, 1, 10000)
  const size = numberParam(req.query.size, 12, 100)
  const sort = req.query.sort === 'amount' ? 'amount' : req.query.sort === 'deadline' ? 'deadline' : 'createdAt'
  const [items, total] = await Promise.all([
    claims.find(filter, { projection: { snapshot: 0, answers: 0, evidence: 0, events: 0 } })
      .sort({ [sort]: req.query.order === 'asc' ? 1 : -1, _id: 1 }).skip((page - 1) * size).limit(size).toArray(),
    claims.countDocuments(filter)
  ])
  res.json({ items, total, page, size })
})
api.get('/dashboard', async (req, res) => {
  const filter = filters(req)
  const metrics = {
    total: { $sum: 1 },
    pending: { $sum: { $cond: [{ $in: ['$status', ['pending', 'information']] }, 1, 0] } },
    approved: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
    rejected: { $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] } },
    requested: { $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 0, '$amount'] } },
    payout: { $sum: '$approvedAmount' },
    averageMs: { $avg: '$processingMs' }
  }
  const deadlineFilter = { status: { $in: ['pending', 'information'] }, deadline: { $lte: due(48) } }
  const [summary] = await claims.aggregate([{ $match: filter }, { $facet: {
    totals: [{ $group: { _id: null, ...metrics } }],
    products: [{ $group: { _id: '$productId', name: { $first: '$productName' }, ...metrics } }, { $sort: { name: 1 } }],
    deadlineCount: [{ $match: deadlineFilter }, { $count: 'total' }],
    deadlines: [{ $match: deadlineFilter },
      { $sort: { deadline: 1 } }, { $limit: 20 }, { $project: { productName: 1, deadline: 1, status: 1 } }]
  } }]).toArray()
  res.json(summary)
})
api.get('/notifications', async (req, res) => {
  const actor = actorOf(req)
  const filter = claimScope(actor)
  const list = actor.role === 'customer'
    ? await claims.aggregate([{ $match: filter }, { $unwind: '$events' },
      { $match: { 'events.action': { $in: ['approved', 'rejected', 'information requested'] } } },
      { $sort: { 'events.at': -1 } }, { $limit: 15 },
      { $project: { productName: 1, action: '$events.action', at: '$events.at' } }]).toArray()
    : await claims.aggregate([{ $match: { ...filter, status: 'pending' } },
      { $addFields: { assignment: { $arrayElemAt: ['$stages', '$stage'] } } },
      { $match: { 'assignment.role': actor.role } }, { $sort: { deadline: 1 } }, { $limit: 15 },
      { $project: { productName: 1, action: { $literal: 'assigned to your queue' } } }]).toArray()
  res.json(list)
})
api.post('/claims', allow('customer'), async (req, res) => {
  const actor = actorOf(req)
  const product = await products.findOne({ _id: objectId(req.body.productId), orgId: actor.orgId, published: { $exists: true } })
  if (!product) return fail(404, 'Product unavailable')
  const result = await claims.insertOne({
    orgId: actor.orgId, customerId: actor._id.toHexString(), productId: product._id.toHexString(), productName: product.name,
    status: 'draft', amount: 0, answers: {}, evidence: [], revision: 0, createdAt: timestamp(), events: [event(actor, 'draft created')]
  })
  res.status(201).json({ id: result.insertedId })
})
async function getClaim(req: Request) {
  const claim = await claims.findOne({ _id: objectId(req.params.id), ...claimScope(actorOf(req)) })
  return claim ?? fail(404, 'Claim not found')
}
async function definitionOf(claim: Claim) {
  if (claim.snapshot) return { definition: claim.snapshot, version: claim.version! }
  const product = await products.findOne({ _id: objectId(claim.productId), orgId: claim.orgId })
  if (!product?.published) return fail(409, 'Published definition unavailable')
  return { definition: product.published, version: product.version }
}
async function change(claim: Claim & { _id: ObjectId }, patch: Partial<Claim>, entry: Event, revision: unknown) {
  if (revision !== claim.revision) return fail(409, 'Claim changed. Reload and retry.')
  const updated = await claims.findOneAndUpdate({ _id: claim._id, orgId: claim.orgId, revision: claim.revision },
    { $set: patch, $inc: { revision: 1 }, $push: { events: entry } }, { returnDocument: 'after' })
  return updated ?? fail(409, 'Claim changed. Reload and retry.')
}
api.get('/claims/:id', async (req, res) => {
  const claim = await getClaim(req)
  res.json({ ...claim, ...(await definitionOf(claim)) })
})
function validateFiles(fields: Field[], answers: Answers, ids: Set<string>, prefix = '') {
  const errors: Record<string, string> = {}
  for (const field of fields) {
    const value = answers[field.key]
    if (field.type === 'file' && typeof value === 'string' && !ids.has(value)) errors[prefix + field.key] = 'Select evidence uploaded to this claim'
    if (field.type === 'group' && Array.isArray(value)) value.forEach((row, index) => Object.assign(errors,
      validateFiles(field.fields ?? [], row as Answers, ids, prefix + field.key + '.' + index + '.')))
  }
  return errors
}
api.put('/claims/:id', allow('customer'), async (req, res) => {
  const actor = actorOf(req)
  const claim = await getClaim(req)
  if (!['draft', 'information'].includes(claim.status)) return fail(409, 'Claim cannot be edited in this status')
  const { amount, answers, submit, revision, version: expectedVersion } = req.body
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || !shape(answers)) return fail(422, 'Enter a valid amount and claim answers')
  const { definition, version } = await definitionOf(claim)
  if (expectedVersion !== version) return fail(409, 'The published form changed. Reload to review the latest version.')
  const result = evaluate(definition.fields, answers)
  const statuses = new Set(claim.evidence.filter(evidence => evidence.status !== 'rejected').map(evidence => evidence.id))
  const values = { ...result.answers, claim_amount: amount, insurance_type: claim.productName }
  const requirements = [...definition.documents, ...(definition.documentRules ?? []).filter(rule => check(rule.when, values)).map(rule => rule.document)]
  const errors = { ...result.errors, ...validateFiles(definition.fields, result.answers, statuses) }
  if (submit) {
    if (amount <= 0 || amount > definition.limit) errors.claim_amount = 'Amount must be positive and within the coverage limit'
    if (!check(definition.eligibility, values)) errors.eligibility = 'This claim does not meet the eligibility rule'
    for (const label of requirements) if (!claim.evidence.some(evidence => evidence.label === label && statuses.has(evidence.id))) errors['document: ' + label] = 'Upload this document'
    if (Object.keys(errors).length) return res.status(422).json({ message: 'Review the highlighted requirements', errors })
  }
  // Re-evaluate against the pinned workflow and restart review on resubmission.
  const stages = route(definition, values)
  const stage = 0
  const patch: Partial<Claim> = { amount, answers: submit ? result.answers : answers as Answers }
  if (submit) Object.assign(patch, {
    status: 'pending', snapshot: definition, version, stages, stage,
    submittedAt: claim.submittedAt ?? timestamp(), deadline: due(stages[0].hours)
  })
  const changedFields = [...new Set([...Object.keys(claim.answers), ...Object.keys(patch.answers!)])]
    .filter(key => JSON.stringify(claim.answers[key]) !== JSON.stringify(patch.answers![key]))
  res.json(await change(claim, patch, event(actor, submit ? 'submitted' : 'answers saved', {
    changedFields, amountChanged: amount !== claim.amount, assignedStage: submit ? stages[stage].label : undefined
  }), revision))
})
api.post('/claims/:id/decision', allow('officer', 'reviewer'), async (req, res) => {
  const actor = actorOf(req)
  const claim = await getClaim(req)
  const stage = claim.stages?.[claim.stage ?? 0]
  if (!authorizeReview(claim.status, stage?.role, actor.role)) return fail(403, 'This claim is assigned to a different queue')
  const action = req.body.action
  const note = commentOf(req.body.note)
  if (!['approve', 'reject', 'information'].includes(action) || (action !== 'approve' && !note)) return fail(422, 'Choose an action and provide a reason when returning or rejecting')
  if (action === 'reject' && stage?.allowReject === false) return fail(422, 'This stage does not allow rejection')
  const nextIndex = (claim.stage ?? 0) + 1
  const next = claim.stages?.[nextIndex]
  const closedAt = timestamp()
  const processingMs = closedAt.getTime() - (claim.submittedAt ?? claim.createdAt).getTime()
  let patch: Partial<Claim>
  let label: string
  if (action === 'information') { patch = { status: 'information' }; label = 'information requested' }
  else if (action === 'reject') { patch = { status: 'rejected', closedAt, processingMs }; label = 'rejected' }
  else if (next) { patch = { stage: nextIndex, deadline: due(next.hours) }; label = 'forwarded' }
  else {
    const approvedAmount = req.body.approvedAmount ?? claim.amount
    if (typeof approvedAmount !== 'number' || !Number.isFinite(approvedAmount) || approvedAmount < 0 || approvedAmount > claim.amount) return fail(422, 'Approved amount must be between zero and the requested amount')
    patch = { status: 'approved', closedAt, processingMs, approvedAmount }; label = 'approved'
  }
  res.json(await change(claim, patch, event(actor, label, { note, stage: stage?.label, next: next?.label }), req.body.revision))
})
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 3 } })
api.post('/claims/:id/evidence', allow('customer'), upload.single('file'), async (req, res) => {
  const claim = await getClaim(req)
  if (!['draft', 'information'].includes(claim.status) || claim.evidence.length >= 20) return fail(409, 'Evidence cannot be added to this claim')
  const { file } = req
  const label = commentOf(req.body.label).slice(0, 100)
  if (!file || !label) return fail(422, 'Choose a file and enter a document label')
  const signature = file.buffer.subarray(0, 8).toString('hex')
  const mime = signature.startsWith('255044462d') ? 'application/pdf'
    : signature.startsWith('89504e470d0a1a0a') ? 'image/png'
    : signature.startsWith('ffd8ff') ? 'image/jpeg' : ''
  if (!mime || file.mimetype !== mime) return fail(422, 'Upload a valid PDF, PNG or JPEG')
  const id = new ObjectId()
  await files.insertOne({ _id: id, orgId: claim.orgId, claimId: claim._id.toHexString(), bytes: file.buffer })
  try {
    const evidence = { id: id.toHexString(), name: file.originalname.slice(0, 150), label, mime, status: 'unverified' as const }
    res.status(201).json(await change(claim, { evidence: [...claim.evidence, evidence] }, event(actorOf(req), 'evidence uploaded', { label }), Number(req.body.revision)))
  } catch (error) {
    await files.deleteOne({ _id: id, orgId: claim.orgId })
    throw error
  }
})
api.get('/claims/:id/evidence/:file', async (req, res) => {
  const claim = await getClaim(req)
  const evidence = claim.evidence.find(item => item.id === req.params.file)
  if (!evidence) return fail(404, 'Document not found')
  const file = await files.findOne({ _id: objectId(evidence.id), orgId: claim.orgId, claimId: claim._id.toHexString() })
  if (!file) return fail(404, 'Document not found')
  res.attachment(evidence.name).type(evidence.mime).send(file.bytes)
})
api.patch('/claims/:id/evidence/:file', allow('officer', 'reviewer'), async (req, res) => {
  const claim = await getClaim(req)
  const actor = actorOf(req)
  if (!authorizeReview(claim.status, claim.stages?.[claim.stage ?? 0]?.role, actor.role)) return fail(403, 'Claim is assigned to a different queue')
  const { status, revision } = req.body
  if (!['verified', 'rejected', 'unverified'].includes(status)) return fail(422, 'Choose a verification status')
  const prior = claim.evidence.find(item => item.id === req.params.file)
  if (!prior) return fail(404, 'Document not found')
  const comment = commentOf(req.body.comment)
  res.json(await change(claim, { evidence: claim.evidence.map(item => item.id === prior.id ? { ...item, status, comment } : item) },
    event(actor, 'evidence reviewed', { label: prior.label, status, comment }), revision))
})
async function escalate() {
  const overdue = claims.find({ status: 'pending', deadline: { $lte: timestamp() } })
  for await (const claim of overdue) {
    const index = claim.stage ?? 0
    const stage = claim.stages?.[index]
    if (!stage?.escalateTo || stage.role === stage.escalateTo) continue
    await claims.updateOne({ _id: claim._id, orgId: claim.orgId, revision: claim.revision }, {
      $set: { ['stages.' + index + '.role']: stage.escalateTo, deadline: due(stage.hours) },
      $inc: { revision: 1 },
      $push: { events: { at: timestamp(), actor: 'System', action: 'escalated', details: { stage: stage.label, next: stage.escalateTo } } }
    })
  }
}
app.use((error: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  const status = error instanceof multer.MulterError ? 422 : error.status ?? 500
  if (status >= 500) console.error(error)
  res.status(status).json({ message: status >= 500 ? 'An unexpected error occurred' : error.message })
})
const port = Number(process.env.PORT ?? 3001)
await client.connect()
await indexes()
const escalation = setInterval(() => void escalate().catch(error => console.error(error)), 30_000)
escalation.unref()
app.listen(port, '0.0.0.0', () => console.log('Claimdesk API listening on port ' + port))

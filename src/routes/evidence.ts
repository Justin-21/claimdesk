import { Router } from 'express'
import multer from 'multer'
import { ObjectId } from 'mongodb'
import { actorOf, allow } from '../auth'
import { authorizeReview } from '../domain'
import { commentOf, fail, objectId } from '../http'
import { change, event, getClaim } from '../services/claims'
import { files } from '../store'

export const evidenceRoutes = Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 3 },
})
evidenceRoutes.post(
  '/claims/:id/evidence',
  allow('customer'),
  upload.single('file'),
  async (req, res) => {
    const claim = await getClaim(req)
    if (!['draft', 'information'].includes(claim.status) || claim.evidence.length >= 20)
      return fail(409, 'Evidence cannot be added to this claim')
    const { file } = req
    const label = commentOf(req.body.label).slice(0, 100)
    if (!file || !label) return fail(422, 'Choose a file and enter a document label')
    const signature = file.buffer.subarray(0, 8).toString('hex')
    const mime = signature.startsWith('255044462d')
      ? 'application/pdf'
      : signature.startsWith('89504e470d0a1a0a')
        ? 'image/png'
        : signature.startsWith('ffd8ff')
          ? 'image/jpeg'
          : ''
    if (!mime || file.mimetype !== mime) return fail(422, 'Upload a valid PDF, PNG or JPEG')
    const id = new ObjectId()
    await files.insertOne({
      _id: id,
      orgId: claim.orgId,
      claimId: claim._id.toHexString(),
      bytes: file.buffer,
    })
    try {
      const evidence = {
        id: id.toHexString(),
        name: file.originalname.slice(0, 150),
        label,
        mime,
        status: 'unverified' as const,
      }
      res
        .status(201)
        .json(
          await change(
            claim,
            { evidence: [...claim.evidence, evidence] },
            event(actorOf(req), 'evidence uploaded', { label }),
            Number(req.body.revision)
          )
        )
    } catch (error) {
      await files.deleteOne({ _id: id, orgId: claim.orgId })
      throw error
    }
  }
)
evidenceRoutes.get('/claims/:id/evidence/:file', async (req, res) => {
  const claim = await getClaim(req)
  const evidence = claim.evidence.find((item) => item.id === req.params.file)
  if (!evidence) return fail(404, 'Document not found')
  const file = await files.findOne({
    _id: objectId(evidence.id),
    orgId: claim.orgId,
    claimId: claim._id.toHexString(),
  })
  if (!file) return fail(404, 'Document not found')
  res.attachment(evidence.name).type(evidence.mime).send(file.bytes)
})
evidenceRoutes.patch(
  '/claims/:id/evidence/:file',
  allow('officer', 'reviewer'),
  async (req, res) => {
    const claim = await getClaim(req)
    const actor = actorOf(req)
    if (!authorizeReview(claim.status, claim.stages?.[claim.stage ?? 0]?.role, actor.role))
      return fail(403, 'Claim is assigned to a different queue')
    const { status, revision } = req.body
    if (!['verified', 'rejected', 'unverified'].includes(status))
      return fail(422, 'Choose a verification status')
    const prior = claim.evidence.find((item) => item.id === req.params.file)
    if (!prior) return fail(404, 'Document not found')
    const comment = commentOf(req.body.comment)
    res.json(
      await change(
        claim,
        {
          evidence: claim.evidence.map((item) =>
            item.id === prior.id ? { ...item, status, comment } : item
          ),
        },
        event(actor, 'evidence reviewed', { label: prior.label, status, comment }),
        revision
      )
    )
  }
)

import { Router } from 'express'
import { randomBytes } from 'node:crypto'
import { actorOf, allow, authenticate, digest, tokenOf } from '../auth'
import { fail, objectId } from '../http'
import { orgs, sessions, users, verifyPassword, type Actor } from '../store'

export const sessionRoutes = Router()

sessionRoutes.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {}
  if (typeof email !== 'string' || typeof password !== 'string' || password.length > 128)
    return fail(400, 'Enter an email and password')
  const user = await users.findOne({ email: email.trim().toLowerCase() })
  if (!user || !verifyPassword(password, user.password))
    return fail(401, 'Invalid email or password')
  const token = randomBytes(32).toString('hex')
  await sessions.insertOne({
    digest: digest(token),
    userId: user._id,
    expires: new Date(Date.now() + 8 * 3_600_000),
  })
  res.json({ token })
})
sessionRoutes.get('/me', authenticate, async (req, res) => {
  const actor = actorOf(req)
  const { password: _password, ...safe } = actor as Actor & { password?: string }
  const org = actor.orgId ? await orgs.findOne({ _id: objectId(actor.orgId) }) : null
  res.json({ ...safe, organization: org?.name })
})
sessionRoutes.post('/logout', authenticate, async (req, res) => {
  await sessions.deleteOne({ digest: digest(tokenOf(req)!) })
  res.sendStatus(204)
})
sessionRoutes.get('/organizations', authenticate, allow('super'), async (_req, res) => {
  res.json(await orgs.find().sort({ name: 1 }).toArray())
})

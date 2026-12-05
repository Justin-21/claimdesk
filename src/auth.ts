import { createHash } from 'node:crypto'
import type { Request, RequestHandler } from 'express'
import { permits } from './access'
import type { Role } from './domain'
import { fail } from './http'
import { sessions, users, type Actor } from './store'

type Authed = Request & { actor: Actor }
export const digest = (token: string) => createHash('sha256').update(token).digest('hex')
export const tokenOf = (req: Request) =>
  req.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
export const actorOf = (req: Request) => (req as Authed).actor

export const allow =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!permits(actorOf(req).role, roles)) return fail(403, 'Permission denied')
    next()
  }

export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = tokenOf(req)
  const session =
    token && (await sessions.findOne({ digest: digest(token), expires: { $gt: new Date() } }))
  const actor =
    session && (await users.findOne({ _id: session.userId }, { projection: { password: 0 } }))
  if (!actor) return fail(401, 'Sign in to continue')
  ;(req as Authed).actor = actor
  next()
}

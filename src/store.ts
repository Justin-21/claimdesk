import { MongoClient, ObjectId } from 'mongodb'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { config } from './config'
import type { Answers, Definition, Role, Stage, Status } from './domain'

export const client = new MongoClient(config.mongoUrl, { promoteBuffers: true })
export const db = client.db(config.mongoDb)
export type User = {
  orgId: string
  email: string
  name: string
  role: Role
  seniorReviewer?: boolean
  password: string
}
export type Actor = Omit<User, 'password'> & { _id: ObjectId }
export type Product = {
  orgId: string
  name: string
  draft: Definition
  published?: Definition
  version: number
  revision: number
}
export type Evidence = {
  id: string
  name: string
  label: string
  mime: string
  status: 'unverified' | 'verified' | 'rejected'
  comment?: string
}
export type Event = { at: Date; actor: string; action: string; details?: unknown }
export type Claim = {
  orgId: string
  customerId: string
  productId: string
  productName: string
  revision: number
  status: Status
  amount: number
  approvedAmount?: number
  answers: Answers
  evidence: Evidence[]
  snapshot?: Definition
  version?: number
  stages?: Stage[]
  stage?: number
  deadline?: Date
  createdAt: Date
  submittedAt?: Date
  closedAt?: Date
  processingMs?: number
  events: Event[]
}
export const users = db.collection<User>('users')
export const orgs = db.collection<{ name: string }>('organizations')
export const products = db.collection<Product>('products')
export const claims = db.collection<Claim>('claims')
export const sessions = db.collection<{ digest: string; userId: ObjectId; expires: Date }>(
  'sessions'
)
export const files = db.collection<{
  _id: ObjectId
  claimId: string
  orgId: string
  bytes: Buffer
}>('files')
export function hashPassword(password: string, salt = randomBytes(16).toString('hex')) {
  return salt + ':' + scryptSync(password, salt, 64).toString('hex')
}
export function verifyPassword(password: string, hash: string) {
  return timingSafeEqual(Buffer.from(hash), Buffer.from(hashPassword(password, hash.split(':')[0])))
}
export async function indexes() {
  await Promise.all([
    users.createIndex({ email: 1 }, { unique: true }),
    sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
    sessions.createIndex({ digest: 1 }, { unique: true }),
    claims.createIndex({ orgId: 1, createdAt: -1 }),
    claims.createIndex({ orgId: 1, customerId: 1, createdAt: -1 }),
  ])
}

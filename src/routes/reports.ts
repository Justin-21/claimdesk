import { Router } from 'express'
import type { Request } from 'express'
import { ObjectId } from 'mongodb'
import { actorOf } from '../auth'
import { claimScope, due } from '../services/claims'
import { claims, type Claim } from '../store'

export const reportRoutes = Router()

function filters(req: Request) {
  const query: import('mongodb').Filter<Claim> = claimScope(actorOf(req))
  const { status, product, from, to, q } = req.query
  if (
    typeof status === 'string' &&
    ['draft', 'pending', 'information', 'approved', 'rejected'].includes(status)
  )
    query.status = status as Claim['status']
  if (typeof product === 'string' && product) query.productId = product
  const start =
    typeof from === 'string' && Number.isFinite(Date.parse(from)) ? new Date(from) : undefined
  const end =
    typeof to === 'string' && Number.isFinite(Date.parse(to))
      ? new Date(Date.parse(to) + 86_400_000)
      : undefined
  if (start || end) query.createdAt = { ...(start && { $gte: start }), ...(end && { $lt: end }) }
  if (typeof q === 'string' && q.trim()) {
    const search = q
      .trim()
      .slice(0, 100)
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    query.$or = [{ productName: { $regex: search, $options: 'i' } }]
    if (/^[a-f\d]{24}$/i.test(q.trim())) query.$or.push({ _id: new ObjectId(q.trim()) })
  }
  return query
}
const numberParam = (value: unknown, fallback: number, max: number) =>
  Math.min(max, Math.max(1, Math.trunc(Number(value)) || fallback))
reportRoutes.get('/claims', async (req, res) => {
  const filter = filters(req)
  const page = numberParam(req.query.page, 1, 10000)
  const size = numberParam(req.query.size, 12, 100)
  const sort =
    req.query.sort === 'amount'
      ? 'amount'
      : req.query.sort === 'deadline'
        ? 'deadline'
        : 'createdAt'
  const [items, total] = await Promise.all([
    claims
      .find(filter, { projection: { snapshot: 0, answers: 0, evidence: 0, events: 0 } })
      .sort({ [sort]: req.query.order === 'asc' ? 1 : -1, _id: 1 })
      .skip((page - 1) * size)
      .limit(size)
      .toArray(),
    claims.countDocuments(filter),
  ])
  res.json({ items, total, page, size })
})
reportRoutes.get('/dashboard', async (req, res) => {
  const filter = filters(req)
  const metrics = {
    total: { $sum: 1 },
    pending: { $sum: { $cond: [{ $in: ['$status', ['pending', 'information']] }, 1, 0] } },
    approved: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
    rejected: { $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] } },
    requested: { $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 0, '$amount'] } },
    payout: { $sum: '$approvedAmount' },
    averageMs: { $avg: '$processingMs' },
  }
  const deadlineFilter = {
    status: { $in: ['pending', 'information'] },
    deadline: { $lte: due(48) },
  }
  const [summary] = await claims
    .aggregate([
      { $match: filter },
      {
        $facet: {
          totals: [{ $group: { _id: null, ...metrics } }],
          products: [
            { $group: { _id: '$productId', name: { $first: '$productName' }, ...metrics } },
            { $sort: { name: 1 } },
          ],
          deadlineCount: [{ $match: deadlineFilter }, { $count: 'total' }],
          deadlines: [
            { $match: deadlineFilter },
            { $sort: { deadline: 1 } },
            { $limit: 20 },
            { $project: { productName: 1, deadline: 1, status: 1 } },
          ],
        },
      },
    ])
    .toArray()
  res.json(summary)
})
reportRoutes.get('/notifications', async (req, res) => {
  const actor = actorOf(req)
  const filter = claimScope(actor)
  const list =
    actor.role === 'customer'
      ? await claims
          .aggregate([
            { $match: filter },
            { $unwind: '$events' },
            {
              $match: {
                'events.action': { $in: ['approved', 'rejected', 'information requested'] },
              },
            },
            { $sort: { 'events.at': -1 } },
            { $limit: 15 },
            { $project: { productName: 1, action: '$events.action', at: '$events.at' } },
          ])
          .toArray()
      : await claims
          .aggregate([
            { $match: { ...filter, status: 'pending' } },
            { $addFields: { assignment: { $arrayElemAt: ['$stages', '$stage'] } } },
            {
              $match: {
                'assignment.role': actor.role,
                ...(!actor.seniorReviewer && { 'assignment.seniorOnly': { $ne: true } }),
              },
            },
            { $sort: { deadline: 1 } },
            { $limit: 15 },
            { $project: { productName: 1, action: { $literal: 'assigned to your queue' } } },
          ])
          .toArray()
  res.json(list)
})

import multer from 'multer'
import { ObjectId } from 'mongodb'
import type { ErrorRequestHandler } from 'express'

export const fail = (status: number, message: string): never => {
  throw Object.assign(new Error(message), { status })
}
export function objectId(value: unknown): ObjectId {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) return fail(404, 'Not found')
  return new ObjectId(value)
}

export const shape = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
export const commentOf = (value: unknown) =>
  typeof value === 'string' ? value.trim().slice(0, 2000) : ''

export const errorHandler: ErrorRequestHandler = (
  error: Error & { status?: number },
  _req,
  res,
  _next
) => {
  const status = error instanceof multer.MulterError ? 422 : (error.status ?? 500)
  if (status >= 500) console.error(error)
  res
    .status(status)
    .json({ message: status >= 500 ? 'An unexpected error occurred' : error.message })
}

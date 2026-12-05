import type { Actor, Claim, Product } from '../src/store'
import type { Definition } from '../src/domain'
export type Person = Omit<Actor, '_id'> & { _id: string; organization?: string }
export type ProductView = Product & { _id: string }
export type ClaimView = Claim & { _id: string; definition: Definition; version: number }
export type Metrics = {
  _id: string
  name?: string
  total: number
  pending: number
  approved: number
  rejected: number
  requested: number
  payout: number
  averageMs?: number
}
export type Summary = {
  totals: Metrics[]
  products: Metrics[]
  deadlines: ClaimView[]
  deadlineCount: { total: number }[]
}
export const money = (amount: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount)
export const date = (value: Date | string) =>
  new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
export const hours = (ms?: number) => (ms == null ? '—' : (ms / 3600000).toFixed(1) + ' h')
export const statusName = (status: string) =>
  status === 'information' ? 'Needs information' : status[0].toUpperCase() + status.slice(1)
export const roles = {
  super: 'Super Admin',
  admin: 'Organization Admin',
  officer: 'Claims Officer',
  reviewer: 'Reviewer',
  customer: 'Customer',
}

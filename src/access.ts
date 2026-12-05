import type { Role } from './domain'
export function scope(actor: { orgId: string; role: Role; id: string }) {
  return actor.role === 'customer'
    ? { orgId: actor.orgId, customerId: actor.id }
    : { orgId: actor.orgId }
}
export function permits(role: Role, allowed: Role[]) {
  return allowed.includes(role)
}

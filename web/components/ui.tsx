import type { ReactNode } from 'react'
import { statusName } from '../types'

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">
        ✓
      </span>
      Claimdesk
    </div>
  )
}
export function Feedback({
  error,
  loading,
  children,
}: {
  error: string
  loading: boolean
  children: ReactNode
}) {
  if (error)
    return (
      <div className="alert" role="alert">
        {error}
      </div>
    )
  if (loading)
    return (
      <div className="panel muted" role="status">
        Loading…
      </div>
    )
  return children
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={'badge ' + status}>{statusName(status)}</span>
}
export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
    </header>
  )
}

import type { ReactNode } from 'react'

export function EditorSection({
  title,
  description,
  children,
}: {
  title: ReactNode
  description?: string
  children: ReactNode
}) {
  return (
    <details className="editor-section">
      <summary>
        <span className="editor-summary">
          <strong>{title}</strong>
          {description && <small>{description}</small>}
        </span>
      </summary>
      <div className="editor-content">{children}</div>
    </details>
  )
}

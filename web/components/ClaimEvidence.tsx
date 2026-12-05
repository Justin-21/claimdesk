import { useId, type FormEvent } from 'react'
import type { Evidence } from '../../src/store'
import { StatusBadge } from './ui'

export function ClaimEvidence({
  evidence,
  revision,
  documents,
  errors,
  editable,
  canReview,
  busy,
  onUpload,
  onDownload,
  onReview,
}: {
  evidence: Evidence[]
  revision: number
  documents: string[]
  errors: Record<string, string>
  editable: boolean
  canReview: boolean
  busy: boolean
  onUpload: (event: FormEvent<HTMLFormElement>) => void
  onDownload: (fileId: string, name: string) => void
  onReview: (fileId: string, status: string, comment: string) => void
}) {
  const labelList = useId()
  return (
    <section className="panel stack">
      <h2>Supporting evidence</h2>
      {!!documents.length && (
        <ul className="requirements">
          {documents.map((name) => (
            <li key={name}>
              {name}
              {errors['document: ' + name] && (
                <small className="error"> · {errors['document: ' + name]}</small>
              )}
            </li>
          ))}
        </ul>
      )}
      {editable && (
        <form className="stack" onSubmit={onUpload}>
          <label>
            Document label
            <input name="label" list={labelList} required maxLength={100} />
          </label>
          <datalist id={labelList}>
            {documents.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <label>
            PDF, PNG or JPEG, up to 5 MB
            <input name="file" type="file" required accept="application/pdf,image/png,image/jpeg" />
          </label>
          <button className="secondary fit" disabled={busy}>
            Upload evidence
          </button>
        </form>
      )}
      {evidence.map((file) => (
        <article className="builder-item" key={file.id}>
          <div className="row spread">
            <div>
              <strong>{file.label}</strong>
              <div className="muted">{file.name}</div>
            </div>
            <StatusBadge status={file.status} />
          </div>
          {file.comment && <p>{file.comment}</p>}
          <button className="quiet fit" onClick={() => onDownload(file.id, file.name)}>
            Download
          </button>
          {canReview && (
            <form
              className="form-grid"
              key={file.id + revision}
              onSubmit={(e) => {
                e.preventDefault()
                const data = new FormData(e.currentTarget)
                onReview(file.id, String(data.get('status')), String(data.get('comment')))
              }}
            >
              <label>
                Verification
                <select name="status" defaultValue={file.status}>
                  <option>unverified</option>
                  <option>verified</option>
                  <option>rejected</option>
                </select>
              </label>
              <label>
                Reviewer comment
                <input name="comment" defaultValue={file.comment} maxLength={2000} />
              </label>
              <button className="secondary fit" disabled={busy}>
                Save verification
              </button>
            </form>
          )}
        </article>
      ))}
      {!evidence.length && <p className="muted">No evidence uploaded.</p>}
    </section>
  )
}

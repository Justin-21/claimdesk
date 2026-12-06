import { useState } from 'react'
import { validateDefinition } from '../src/domain'
import { api } from './api'
import { CoverageEditor } from './components/CoverageEditor'
import { WorkflowEditor } from './components/WorkflowEditor'
import { FieldsEditor } from './components/FieldsEditor'
import { FormPreview } from './components/FormPreview'
import type { ProductView } from './types'

export function Builder({
  initial,
  changed,
}: {
  initial: ProductView
  changed: (product: ProductView) => void
}) {
  const [product, setProduct] = useState(initial)
  const [draft, setDraft] = useState(initial.draft)
  const [tab, setTab] = useState('Form')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  let definitionError = ''
  try {
    validateDefinition(draft)
  } catch (error) {
    definitionError = (error as Error).message
  }
  const keys = [
    ...new Set(['claim_amount', 'insurance_type', ...draft.fields.map((field) => field.key)]),
  ]
  async function save(publish: boolean) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      validateDefinition(draft)
      let updated = await api<ProductView>('/products/' + product._id, 'PUT', {
        draft,
        revision: product.revision,
      })
      setProduct(updated)
      changed(updated)
      if (publish) {
        updated = await api<ProductView>('/products/' + product._id + '/publish', 'POST', {
          revision: updated.revision,
        })
        setProduct(updated)
        changed(updated)
      }
      setNotice(publish ? 'Published version ' + updated.version : 'Draft saved')
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="panel stack">
      <div className="row spread">
        <div>
          <h2>{product.name}</h2>
          <p className="muted">
            {product.version
              ? 'Published version ' + product.version
              : 'Awaiting first publication'}
          </p>
        </div>
        <div className="row">
          <button
            className="secondary"
            disabled={busy || !!definitionError}
            onClick={() => void save(false)}
          >
            Save draft
          </button>
          <button disabled={busy || !!definitionError} onClick={() => void save(true)}>
            Publish version
          </button>
        </div>
      </div>
      {definitionError && (
        <div className="alert" role="alert">
          {definitionError}
        </div>
      )}
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="success" role="status">
          {notice}
        </div>
      )}
      <nav className="tabs" aria-label="Product settings">
        {['Form', 'Workflow', 'Coverage', 'Preview as customer'].map((name) => (
          <button
            className={tab === name ? 'selected' : 'quiet'}
            key={name}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      {tab === 'Form' && (
        <FieldsEditor fields={draft.fields} update={(fields) => setDraft({ ...draft, fields })} />
      )}
      {tab === 'Preview as customer' &&
        (definitionError ? (
          <p className="muted">Resolve the draft errors to open the preview.</p>
        ) : (
          <FormPreview definition={draft} productName={product.name} />
        ))}
      {tab === 'Workflow' && (
        <WorkflowEditor
          stages={draft.stages}
          keys={keys}
          update={(stages) => setDraft({ ...draft, stages })}
        />
      )}
      {tab === 'Coverage' && (
        <CoverageEditor
          draft={draft}
          keys={keys}
          update={(patch) => setDraft({ ...draft, ...patch })}
        />
      )}
    </section>
  )
}

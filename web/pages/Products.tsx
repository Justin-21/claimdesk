import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { Builder } from '../Builder'
import { PageHeader } from '../components/ui'
import type { ProductView } from '../types'

export function Products({
  items,
  refresh,
}: {
  items: ProductView[]
  refresh: () => Promise<ProductView[]>
}) {
  const [selected, setSelected] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const product = items.find((item) => item._id === selected)
  async function create(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { id } = await api<{ id: string }>('/products', 'POST', { name })
      await refresh()
      setSelected(id)
      setName('')
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="stack">
      <PageHeader
        title="Insurance products"
        description="Build claim forms and publish approval workflows for your organization."
      />
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <div className="products-grid">
        <section className="panel stack">
          <form className="stack" onSubmit={create}>
            <label>
              Product name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={100}
              />
            </label>
            <button disabled={busy}>Create product</button>
          </form>
          <div className="product-links">
            {items.map((item) => (
              <button
                className={item._id === selected ? 'selected' : 'quiet'}
                key={item._id}
                onClick={() => setSelected(item._id)}
              >
                {item.name}
                <small>{item.version ? 'v' + item.version : 'Draft'}</small>
              </button>
            ))}
          </div>
        </section>
        {product ? (
          <Builder
            key={product._id}
            initial={product}
            changed={() => void refresh().catch((error) => setError(error.message))}
          />
        ) : (
          <div className="panel muted">Select a product to edit its form and workflow.</div>
        )}
      </div>
    </div>
  )
}

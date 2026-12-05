import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { ClaimFilters, initialFilters } from '../components/ClaimFilters'
import { Feedback, PageHeader, StatusBadge } from '../components/ui'
import { Pagination } from '../components/Pagination'
import { useQuery } from '../hooks/useQuery'
import { date, money, type ClaimView, type Person, type ProductView } from '../types'

export function ClaimList({
  products,
  person,
  open,
}: {
  products: ProductView[]
  person: Person
  open: (id: string) => void
}) {
  const [filters, setFilters] = useState(initialFilters)
  const [page, setPage] = useState(1)
  const [product, setProduct] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const query = useQuery<{ items: ClaimView[]; total: number; size: number }>(
    '/claims?' + new URLSearchParams({ ...filters, page: String(page) })
  )
  const pages = Math.max(1, Math.ceil((query.data?.total ?? 0) / (query.data?.size ?? 12)))
  async function create(event: FormEvent) {
    event.preventDefault()
    setCreating(true)
    setError('')
    try {
      open((await api<{ id: string }>('/claims', 'POST', { productId: product })).id)
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setCreating(false)
    }
  }
  return (
    <div className="stack">
      <PageHeader
        title="Claims"
        description="Find claims and follow their progress through review."
      />
      {person.role === 'customer' && (
        <form className="panel row start-claim" onSubmit={create}>
          <label>
            Start a claim
            <select required value={product} onChange={(e) => setProduct(e.target.value)}>
              <option value="">Choose insurance type</option>
              {products.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <button disabled={creating || !product}>Create draft</button>
        </form>
      )}
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <ClaimFilters
        value={filters}
        update={(next) => {
          setPage(1)
          setFilters(next)
        }}
        products={products}
        searchable
      />
      <Feedback error={query.error} loading={!query.data}>
        <section className="panel stack">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Claim</th>
                  <th>Insurance type</th>
                  <th>Status</th>
                  <th>Requested</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {query.data?.items.map((claim) => (
                  <tr key={claim._id}>
                    <td>
                      <button className="link" onClick={() => open(claim._id)}>
                        {claim._id.slice(-8).toUpperCase()}
                      </button>
                    </td>
                    <td>{claim.productName}</td>
                    <td>
                      <StatusBadge status={claim.status} />
                    </td>
                    <td>{money(claim.amount)}</td>
                    <td>{date(claim.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!query.data?.items.length && <p className="muted">No claims match these filters.</p>}
          <Pagination
            page={page}
            pages={pages}
            total={query.data?.total ?? 0}
            onPageChange={setPage}
          />
        </section>
      </Feedback>
    </div>
  )
}

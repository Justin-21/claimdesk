import { statusName, type ProductView } from '../types'

const statuses = ['draft', 'pending', 'information', 'approved', 'rejected']

export type Filters = {
  q: string
  product: string
  status: string
  from: string
  to: string
  sort: string
  order: string
}
export const initialFilters: Filters = {
  q: '',
  product: '',
  status: '',
  from: '',
  to: '',
  sort: 'createdAt',
  order: 'desc',
}
export function ClaimFilters({
  value,
  update,
  products,
  searchable,
}: {
  value: Filters
  update: (filters: Filters) => void
  products: ProductView[]
  searchable?: boolean
}) {
  const set = (key: keyof Filters, next: string) => update({ ...value, [key]: next })
  const hasChanges = (Object.keys(initialFilters) as (keyof Filters)[]).some(
    (key) => value[key] !== initialFilters[key]
  )
  return (
    <section
      className={searchable ? 'panel filter-bar is-searchable' : 'panel filter-bar'}
      aria-label="Claim filters"
    >
      <div className="filter-controls">
        {searchable && (
          <label>
            Search
            <input
              placeholder="Product name or claim ID"
              value={value.q}
              onChange={(e) => set('q', e.target.value)}
            />
          </label>
        )}
        <label>
          Insurance type
          <select value={value.product} onChange={(e) => set('product', e.target.value)}>
            <option value="">All types</option>
            {products.map((product) => (
              <option key={product._id} value={product._id}>
                {product.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select value={value.status} onChange={(e) => set('status', e.target.value)}>
            <option value="">All statuses</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {statusName(status)}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input type="date" value={value.from} onChange={(e) => set('from', e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={value.to} onChange={(e) => set('to', e.target.value)} />
        </label>
        {searchable && (
          <label>
            Sort by
            <select
              value={value.sort + ':' + value.order}
              onChange={(e) => {
                const [sort, order] = e.target.value.split(':')
                update({ ...value, sort, order })
              }}
            >
              <option value="createdAt:desc">Newest first</option>
              <option value="createdAt:asc">Oldest first</option>
              <option value="amount:desc">Highest amount</option>
              <option value="amount:asc">Lowest amount</option>
              <option value="deadline:asc">Earliest deadline</option>
            </select>
          </label>
        )}
      </div>
      {hasChanges && (
        <div className="filter-actions">
          <button type="button" className="quiet" onClick={() => update(initialFilters)}>
            Clear filters
          </button>
        </div>
      )}
    </section>
  )
}

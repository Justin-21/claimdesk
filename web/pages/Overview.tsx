import { useState } from 'react'
import { ClaimFilters, initialFilters } from '../components/ClaimFilters'
import { DashboardSummary } from '../components/DashboardSummary'
import { Feedback, PageHeader } from '../components/ui'
import { useQuery } from '../hooks/useQuery'
import { hours, money, type ProductView, type Summary } from '../types'

export function Overview({
  products,
  open,
  report,
}: {
  products: ProductView[]
  open: (id: string) => void
  report?: boolean
}) {
  const [filters, setFilters] = useState(initialFilters)
  const { data, error } = useQuery<Summary>('/dashboard?' + new URLSearchParams(filters))
  return (
    <div className="stack">
      <PageHeader
        title={report ? 'Product reports' : 'Claims overview'}
        description={
          report
            ? 'Compare claim volume, outcomes and processing time by insurance type.'
            : 'Track claim volume, review outcomes and upcoming deadlines.'
        }
      />
      <ClaimFilters value={filters} update={setFilters} products={products} />
      <Feedback error={error} loading={!data}>
        {!report && data && <DashboardSummary data={data} open={open} />}
        <section className="panel stack">
          <h2>Claims by insurance type</h2>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Insurance type</th>
                  <th>Claims</th>
                  <th>Approval rate</th>
                  <th>Avg. processing</th>
                  <th>Requested</th>
                  <th>Approved</th>
                </tr>
              </thead>
              <tbody>
                {data?.products.map((item) => (
                  <tr key={item._id}>
                    <td>{item.name}</td>
                    <td>{item.total}</td>
                    <td>
                      {item.approved + item.rejected
                        ? Math.round((100 * item.approved) / (item.approved + item.rejected)) + '%'
                        : '—'}
                    </td>
                    <td>{hours(item.averageMs)}</td>
                    <td>{money(item.requested)}</td>
                    <td>{money(item.payout)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!data?.products.length && <p className="muted">No claims match these filters.</p>}
        </section>
      </Feedback>
    </div>
  )
}

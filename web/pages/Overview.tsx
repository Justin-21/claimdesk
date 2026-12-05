import { useState } from 'react'
import { ClaimFilters, initialFilters } from '../components/ClaimFilters'
import { Feedback, PageHeader, StatusBadge } from '../components/ui'
import { useQuery } from '../hooks/useQuery'
import { date, hours, money, type ProductView, type Summary } from '../types'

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
  const total = data?.totals[0]
  const cards = [
    ['Total claims', total?.total ?? 0],
    ['Pending claims', total?.pending ?? 0],
    ['Approved claims', total?.approved ?? 0],
    ['Rejected claims', total?.rejected ?? 0],
    ['Requested amount', money(total?.requested ?? 0)],
    ['Approved amount', money(total?.payout ?? 0)],
    ['Avg. processing time', hours(total?.averageMs)],
    ['Due within 48 hours', data?.deadlineCount[0]?.total ?? 0],
  ]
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
        {!report && (
          <>
            <div className="cards">
              {cards.map(([label, value]) => (
                <article className="panel stat" key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </article>
              ))}
            </div>
            <section className="panel stack">
              <div className="row spread">
                <h2>Processing deadlines</h2>
                <span className="muted">Overdue and due in the next 48 hours</span>
              </div>
              {!data?.deadlines.length ? (
                <p className="muted">No claims approaching their deadline.</p>
              ) : (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Claim</th>
                        <th>Insurance type</th>
                        <th>Status</th>
                        <th>Due</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.deadlines.map((claim) => (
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
                          <td>{date(claim.deadline!)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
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

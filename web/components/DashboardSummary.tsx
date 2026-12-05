import { date, hours, money, type Summary } from '../types'
import { StatusBadge } from './ui'

export function DashboardSummary({ data, open }: { data: Summary; open: (id: string) => void }) {
  const totals = data.totals[0]
  const due = data.deadlineCount[0]?.total ?? 0
  const total = totals?.total ?? 0
  const outcomes = [
    { label: 'Pending', value: totals?.pending ?? 0, tone: 'open' },
    { label: 'Approved', value: totals?.approved ?? 0, tone: 'completed' },
    { label: 'Rejected', value: totals?.rejected ?? 0, tone: 'declined' },
    {
      label: 'Draft',
      tone: 'draft',
      value: total - (totals?.pending ?? 0) - (totals?.approved ?? 0) - (totals?.rejected ?? 0),
    },
  ]
  const metrics = [
    { label: 'Requested amount', value: money(totals?.requested ?? 0) },
    { label: 'Approved amount', value: money(totals?.payout ?? 0) },
    { label: 'Avg. processing time', value: hours(totals?.averageMs) },
    { label: 'Due within 48 hours', value: due },
  ]
  const byVolume = [...data.products].sort((a, b) => b.total - a.total)
  const maxVolume = Math.max(1, byVolume[0]?.total ?? 0)

  return (
    <>
      <section className="claims-hero" aria-labelledby="claims-summary-title">
        <div className="hero-content">
          <div className="hero-total">
            <h2 id="claims-summary-title">Total claims</h2>
            <p>{total.toLocaleString('en-IN')}</p>
          </div>
          <div className="hero-breakdown">
            <h3>Status breakdown</h3>
            <div className="status-meter" aria-hidden="true">
              {outcomes
                .filter(({ value }) => value > 0)
                .map(({ label, tone, value }) => (
                  <span key={label} className={'stat-' + tone} style={{ flex: value }} />
                ))}
            </div>
            <dl className="dashboard-counts">
              {outcomes.map(({ label, value, tone }) => (
                <div className={'stat stat-' + tone} key={label}>
                  <dt>
                    <span className="stat-dot" aria-hidden="true" />
                    {label}
                  </dt>
                  <dd>{value.toLocaleString('en-IN')}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>
      <dl className="panel dashboard-metrics">
        {metrics.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="dashboard-grid">
        <section className="panel stack">
          <h2>Claims by status</h2>
          <ul className="chart-legend" aria-label="Chart legend">
            <li className="stat-open">Pending</li>
            <li className="stat-completed">Approved</li>
            <li className="stat-declined">Rejected</li>
            <li className="stat-draft">Draft</li>
          </ul>
          {byVolume.length ? (
            <ul className="volume-list">
              {byVolume.slice(0, 5).map((item) => (
                <li key={item._id}>
                  <div className="row spread">
                    <span>{item.name}</span>
                    <strong>{item.total}</strong>
                  </div>
                  <div
                    className="volume-track"
                    role="img"
                    aria-label={
                      item.pending +
                      ' pending, ' +
                      item.approved +
                      ' approved, ' +
                      item.rejected +
                      ' rejected, ' +
                      (item.total - item.pending - item.approved - item.rejected) +
                      ' drafts'
                    }
                  >
                    <span
                      className="stat-open"
                      style={{ width: (item.pending / maxVolume) * 100 + '%' }}
                    />
                    <span
                      className="stat-completed"
                      style={{ width: (item.approved / maxVolume) * 100 + '%' }}
                    />
                    <span
                      className="stat-declined"
                      style={{ width: (item.rejected / maxVolume) * 100 + '%' }}
                    />
                    <span
                      className="stat-draft"
                      style={{
                        width:
                          ((item.total - item.pending - item.approved - item.rejected) /
                            maxVolume) *
                            100 +
                          '%',
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No claims match these filters.</p>
          )}
        </section>
        <section className="panel stack">
          <div className="row spread">
            <h2>Processing deadlines</h2>
            <span className="deadline-window">{due} due or overdue</span>
          </div>
          {data.deadlines.length ? (
            <ul className="deadline-list">
              {data.deadlines.map((claim) => (
                <li key={claim._id}>
                  <button className="deadline-link" onClick={() => open(claim._id)}>
                    <span>
                      <strong>{claim.productName}</strong>
                      <small>
                        {claim._id.slice(-8).toUpperCase()} · {date(claim.deadline!)}
                      </small>
                    </span>
                    <StatusBadge status={claim.status} />
                    <span className="deadline-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No claims approaching their deadline.</p>
          )}
        </section>
      </div>
    </>
  )
}

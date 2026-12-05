import { Feedback } from '../components/ui'
import { useQuery } from '../hooks/useQuery'
import { date, statusName } from '../types'

export function Notifications({ open }: { open: (id: string) => void }) {
  const { data, error } =
    useQuery<{ _id: string; productName: string; action: string; at?: Date }[]>('/notifications')
  return (
    <div className="stack">
      <h1>Notifications</h1>
      <Feedback error={error} loading={!data}>
        <section className="panel stack">
          {data?.length ? (
            data.map((item, i) => (
              <div className="row spread list-item" key={item._id + i}>
                <div>
                  <strong>{item.productName} claim</strong>
                  <p className="muted">
                    {statusName(item.action)}
                    {item.at ? ' · ' + date(item.at) : ''}
                  </p>
                </div>
                <button className="secondary" onClick={() => open(item._id)}>
                  View claim
                </button>
              </div>
            ))
          ) : (
            <p className="muted">No notifications.</p>
          )}
        </section>
      </Feedback>
    </div>
  )
}

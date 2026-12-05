import type { Event } from '../../src/store'
import { date, statusName } from '../types'

export function ClaimActivity({ events }: { events: Event[] }) {
  return (
    <section className="panel stack">
      <h2>Activity</h2>
      <ol className="timeline">
        {[...events].reverse().map((entry, index) => {
          const details = entry.details as
            | {
                note?: string
                next?: string
                comment?: string
                status?: string
                changedFields?: string[]
                amountChanged?: boolean
              }
            | undefined
          return (
            <li key={index}>
              <strong>{statusName(entry.action)}</strong>
              <small>
                {entry.actor} · {date(entry.at)}
              </small>
              {details?.next && <small>Next stage: {details.next}</small>}
              {details?.status && <small>Evidence: {details.status}</small>}
              {details?.note || details?.comment ? (
                <small>{details.note || details.comment}</small>
              ) : null}
              {!!details?.changedFields?.length && (
                <small>Updated {details.changedFields.join(', ')}</small>
              )}
              {details?.amountChanged && <small>Requested amount updated</small>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

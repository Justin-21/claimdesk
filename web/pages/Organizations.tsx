import { Feedback } from '../components/ui'
import { useQuery } from '../hooks/useQuery'

export function Organizations() {
  const { data, error } = useQuery<{ _id: string; name: string }[]>('/organizations')
  return (
    <div className="stack">
      <h1>Organizations</h1>
      <Feedback error={error} loading={!data}>
        <section className="panel stack">
          {data?.map((item) => (
            <div className="row spread list-item" key={item._id}>
              <strong>{item.name}</strong>
              <code>{item._id}</code>
            </div>
          ))}
        </section>
      </Feedback>
    </div>
  )
}

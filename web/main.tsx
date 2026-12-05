import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ApiError, api, getToken, setToken } from './api'
import { Builder } from './Builder'
import { ClaimDetail } from './Claim'
import { date, hours, money, roles, statusName, type ClaimView, type Person, type ProductView, type Summary } from './types'
import './style.css'

const symbols: Record<string, string> = { Overview: '▦', Claims: '▤', Products: '◇', Reports: '▥', Notifications: '◉', Organizations: '▧' }
const statuses = ['draft', 'pending', 'information', 'approved', 'rejected']
function Brand() { return <div className="brand"><span className="brand-mark">✓</span>Claimdesk</div> }
function Login({ onLogin }: { onLogin: () => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function signIn(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const result = await api<{ token: string }>('/login', 'POST', { email, password })
      setToken(result.token)
      await onLogin()
    } catch (error) { setError((error as Error).message) } finally { setBusy(false) }
  }
  return <main className="login"><div className="login-intro"><Brand /><h1>Insurance claims workspace</h1><p>Configure products, submit evidence and track claims through each review stage.</p><div className="login-decoration" aria-hidden="true">✓</div></div>
    <div className="login-side"><form className="stack login-form" onSubmit={signIn}><div><h2>Sign in</h2><p className="muted">Enter your workspace credentials.</p></div>
      {error && <div className="alert" role="alert">{error}</div>}
      <label>Email address<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
      <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <details><summary>Demo accounts</summary><div className="row">{['admin', 'officer', 'reviewer', 'customer', 'super'].map(role => <button type="button" className="secondary" key={role} onClick={() => {
        setEmail(role === 'super' ? 'super@demo.example' : role + '@aster.example'); setPassword('ClaimdeskDemo!')
      }}>{roles[role as keyof typeof roles]}</button>)}</div></details>
    </form></div></main>
}
function useQuery<T>(path: string) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    setError('')
    void api<T>(path).then(value => { if (active) setData(value) }).catch(error => { if (active) setError(error.message) })
    return () => { active = false }
  }, [path])
  return { data, error }
}
function Feedback({ error, loading, children }: { error: string; loading: boolean; children: ReactNode }) {
  if (error) return <div className="alert" role="alert">{error}</div>
  if (loading) return <div className="panel muted" role="status">Loading…</div>
  return children
}
type Filters = { q: string; product: string; status: string; from: string; to: string; sort: string; order: string }
const blank: Filters = { q: '', product: '', status: '', from: '', to: '', sort: 'createdAt', order: 'desc' }
function FilterBar({ value, update, products, searchable }: { value: Filters; update: (filters: Filters) => void; products: ProductView[]; searchable?: boolean }) {
  const set = (key: keyof Filters, next: string) => update({ ...value, [key]: next })
  return <div className="panel filter-bar">
    {searchable && <label>Search<input placeholder="Product name or claim ID" value={value.q} onChange={e => set('q', e.target.value)} /></label>}
    <label>Insurance type<select value={value.product} onChange={e => set('product', e.target.value)}><option value="">All types</option>{products.map(product => <option key={product._id} value={product._id}>{product.name}</option>)}</select></label>
    <label>Status<select value={value.status} onChange={e => set('status', e.target.value)}><option value="">All statuses</option>{statuses.map(status => <option key={status} value={status}>{statusName(status)}</option>)}</select></label>
    <label>From<input type="date" value={value.from} onChange={e => set('from', e.target.value)} /></label><label>To<input type="date" value={value.to} onChange={e => set('to', e.target.value)} /></label>
    {searchable && <label>Sort by<select value={value.sort + ':' + value.order} onChange={e => { const [sort, order] = e.target.value.split(':'); update({ ...value, sort, order }) }}>
      <option value="createdAt:desc">Newest first</option><option value="createdAt:asc">Oldest first</option><option value="amount:desc">Highest amount</option><option value="amount:asc">Lowest amount</option><option value="deadline:asc">Earliest deadline</option>
    </select></label>}
  </div>
}
function Overview({ products, open, report }: { products: ProductView[]; open: (id: string) => void; report?: boolean }) {
  const [filters, setFilters] = useState(blank)
  const { data, error } = useQuery<Summary>('/dashboard?' + new URLSearchParams(filters))
  const total = data?.totals[0]
  const cards = [
    ['Total claims', total?.total ?? 0], ['Pending claims', total?.pending ?? 0], ['Approved claims', total?.approved ?? 0],
    ['Rejected claims', total?.rejected ?? 0], ['Requested amount', money(total?.requested ?? 0)],
    ['Approved amount', money(total?.payout ?? 0)], ['Avg. processing time', hours(total?.averageMs)],
    ['Due within 48 hours', data?.deadlineCount[0]?.total ?? 0]
  ]
  return <div className="stack">
    <div className="page-header"><div><h1>{report ? 'Product reports' : 'Claims overview'}</h1><p className="muted">{report ? 'Compare claim volume, outcomes and processing time by insurance type.' : 'Track claim volume, review outcomes and upcoming deadlines.'}</p></div></div>
    <FilterBar value={filters} update={setFilters} products={products} />
    <Feedback error={error} loading={!data}>
      {!report && <><div className="cards">{cards.map(([label, value]) => <article className="panel stat" key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>
        <section className="panel stack"><div className="row spread"><h2>Processing deadlines</h2><span className="muted">Overdue and due in the next 48 hours</span></div>
          {!data?.deadlines.length ? <p className="muted">No claims approaching their deadline.</p> : <div className="table-scroll"><table><thead><tr><th>Claim</th><th>Insurance type</th><th>Status</th><th>Due</th></tr></thead><tbody>{data.deadlines.map(claim => <tr key={claim._id}>
            <td><button className="link" onClick={() => open(claim._id)}>{claim._id.slice(-8).toUpperCase()}</button></td><td>{claim.productName}</td><td><span className={'badge ' + claim.status}>{statusName(claim.status)}</span></td><td>{date(claim.deadline!)}</td>
          </tr>)}</tbody></table></div>}
        </section></>}
      <section className="panel stack"><h2>Claims by insurance type</h2><div className="table-scroll"><table>
        <thead><tr><th>Insurance type</th><th>Claims</th><th>Approval rate</th><th>Avg. processing</th><th>Requested</th><th>Approved</th></tr></thead>
        <tbody>{data?.products.map(item => <tr key={item._id}><td>{item.name}</td><td>{item.total}</td><td>{item.approved + item.rejected ? Math.round(100 * item.approved / (item.approved + item.rejected)) + '%' : '—'}</td><td>{hours(item.averageMs)}</td><td>{money(item.requested)}</td><td>{money(item.payout)}</td></tr>)}</tbody>
      </table></div>{!data?.products.length && <p className="muted">No claims match these filters.</p>}</section>
    </Feedback>
  </div>
}
function ClaimList({ products, person, open }: { products: ProductView[]; person: Person; open: (id: string) => void }) {
  const [filters, setFilters] = useState(blank)
  const [page, setPage] = useState(1)
  const [product, setProduct] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const query = useQuery<{ items: ClaimView[]; total: number; size: number }>('/claims?' + new URLSearchParams({ ...filters, page: String(page) }))
  const pages = Math.max(1, Math.ceil((query.data?.total ?? 0) / (query.data?.size ?? 12)))
  async function create(event: FormEvent) {
    event.preventDefault(); setCreating(true); setError('')
    try { open((await api<{ id: string }>('/claims', 'POST', { productId: product })).id) }
    catch (error) { setError((error as Error).message) } finally { setCreating(false) }
  }
  return <div className="stack"><div className="page-header"><div><h1>Claims</h1><p className="muted">Find claims and follow their progress through review.</p></div></div>
    {person.role === 'customer' && <form className="panel row start-claim" onSubmit={create}><label>Start a claim<select required value={product} onChange={e => setProduct(e.target.value)}><option value="">Choose insurance type</option>{products.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label><button disabled={creating || !product}>Create draft</button></form>}
    {error && <div className="alert" role="alert">{error}</div>}
    <FilterBar value={filters} update={next => { setPage(1); setFilters(next) }} products={products} searchable />
    <Feedback error={query.error} loading={!query.data}>
      <section className="panel stack"><div className="table-scroll"><table><thead><tr><th>Claim</th><th>Insurance type</th><th>Status</th><th>Requested</th><th>Created</th></tr></thead>
        <tbody>{query.data?.items.map(claim => <tr key={claim._id}><td><button className="link" onClick={() => open(claim._id)}>{claim._id.slice(-8).toUpperCase()}</button></td><td>{claim.productName}</td><td><span className={'badge ' + claim.status}>{statusName(claim.status)}</span></td><td>{money(claim.amount)}</td><td>{date(claim.createdAt)}</td></tr>)}</tbody>
      </table></div>{!query.data?.items.length && <p className="muted">No claims match these filters.</p>}
      <div className="row spread"><span className="muted">{query.data?.total} claims · Page {page} of {pages}</span><div className="row"><button className="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button className="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div></div></section>
    </Feedback>
  </div>
}
function Products({ items, refresh }: { items: ProductView[]; refresh: () => Promise<ProductView[]> }) {
  const [selected, setSelected] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const product = items.find(item => item._id === selected)
  async function create(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try { const { id } = await api<{ id: string }>('/products', 'POST', { name }); await refresh(); setSelected(id); setName('') }
    catch (error) { setError((error as Error).message) } finally { setBusy(false) }
  }
  return <div className="stack"><div className="page-header"><div><h1>Insurance products</h1><p className="muted">Build claim forms and publish approval workflows for your organization.</p></div></div>
    {error && <div className="alert" role="alert">{error}</div>}
    <div className="products-grid"><section className="panel stack">
      <form className="stack" onSubmit={create}><label>Product name<input value={name} onChange={e => setName(e.target.value)} required maxLength={100} /></label><button disabled={busy}>Create product</button></form>
      <div className="product-links">{items.map(item => <button className={item._id === selected ? 'selected' : 'quiet'} key={item._id} onClick={() => setSelected(item._id)}>{item.name}<small>{item.version ? 'v' + item.version : 'Draft'}</small></button>)}</div>
    </section>{product ? <Builder key={product._id} initial={product} changed={() => void refresh().catch(error => setError(error.message))} /> : <div className="panel muted">Select a product to edit its form and workflow.</div>}</div>
  </div>
}
function Notifications({ open }: { open: (id: string) => void }) {
  const { data, error } = useQuery<{ _id: string; productName: string; action: string; at?: Date }[]>('/notifications')
  return <div className="stack"><h1>Notifications</h1><Feedback error={error} loading={!data}>
    <section className="panel stack">{data?.length ? data.map((item, i) => <div className="row spread list-item" key={item._id + i}>
      <div><strong>{item.productName} claim</strong><p className="muted">{statusName(item.action)}{item.at ? ' · ' + date(item.at) : ''}</p></div><button className="secondary" onClick={() => open(item._id)}>View claim</button>
    </div>) : <p className="muted">No notifications.</p>}</section></Feedback></div>
}
function Organizations() {
  const { data, error } = useQuery<{ _id: string; name: string }[]>('/organizations')
  return <div className="stack"><h1>Organizations</h1><Feedback error={error} loading={!data}><section className="panel stack">
    {data?.map(item => <div className="row spread list-item" key={item._id}><strong>{item.name}</strong><code>{item._id}</code></div>)}
  </section></Feedback></div>
}
function Workspace({ person, signOut }: { person: Person; signOut: () => void }) {
  const [page, setPage] = useState(person.role === 'super' ? 'Organizations' : 'Overview')
  const [claim, setClaim] = useState('')
  const [products, setProducts] = useState<ProductView[]>([])
  const [error, setError] = useState('')
  const nav = person.role === 'super' ? ['Organizations'] : ['Overview', 'Claims', ...(person.role === 'admin' ? ['Products'] : []), 'Reports', 'Notifications']
  async function refresh() { const items = await api<ProductView[]>('/products'); setProducts(items); return items }
  useEffect(() => { if (person.role !== 'super') void refresh().catch(error => setError(error.message)) }, [person.role])
  const open = (id: string) => { setPage('Claims'); setClaim(id); window.scrollTo(0, 0) }
  return <div className="shell"><aside className="sidebar"><Brand /><div className="tenant"><span className="tenant-icon">{(person.organization ?? 'Platform')[0]}</span><span><strong>{person.organization ?? 'Platform administration'}</strong><small>{roles[person.role]}</small></span></div>
    <nav aria-label="Workspace">{nav.map(name => <button key={name} className={page === name ? 'active' : ''} aria-current={page === name ? 'page' : undefined} onClick={() => { setPage(name); setClaim('') }}><span aria-hidden="true">{symbols[name]}</span>{name}</button>)}</nav>
    <div className="sidebar-footer"><strong>{person.name}</strong><small>{person.email}</small><button className="quiet" onClick={signOut}>Sign out</button></div>
  </aside><main className="workspace">
    {error && <div className="alert" role="alert">{error}</div>}
    {claim ? <ClaimDetail key={claim} id={claim} person={person} back={() => setClaim('')} /> : page === 'Overview' || page === 'Reports' ? <Overview key={page} products={products} open={open} report={page === 'Reports'} />
      : page === 'Claims' ? <ClaimList products={products} person={person} open={open} />
      : page === 'Products' ? <Products items={products} refresh={refresh} />
      : page === 'Organizations' ? <Organizations /> : <Notifications open={open} />}
  </main></div>
}
function App() {
  const [person, setPerson] = useState<Person>()
  const [loading, setLoading] = useState(!!getToken())
  async function load() { setPerson(await api<Person>('/me')) }
  useEffect(() => {
    if (getToken()) void load().catch(error => { if (error instanceof ApiError && error.status === 401) setToken(null) }).finally(() => setLoading(false))
  }, [])
  async function signOut() { try { await api('/logout', 'POST') } finally { setToken(null); setPerson(undefined) } }
  if (loading) return <p className="workspace">Opening your workspace…</p>
  return person ? <Workspace person={person} signOut={() => { void signOut().catch(() => undefined) }} /> : <Login onLogin={load} />
}
createRoot(document.getElementById('root')!).render(<App />)

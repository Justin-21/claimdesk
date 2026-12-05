import { useEffect, useState } from 'react'
import { api } from '../api'
import { ClaimDetail } from '../Claim'
import { ClaimList } from '../pages/Claims'
import { Notifications } from '../pages/Notifications'
import { Organizations } from '../pages/Organizations'
import { Overview } from '../pages/Overview'
import { Products } from '../pages/Products'
import { Brand } from './ui'
import { roles, type Person, type ProductView } from '../types'

const symbols: Record<string, string> = {
  Overview: '▦',
  Claims: '▤',
  Products: '◇',
  Reports: '▥',
  Notifications: '◉',
  Organizations: '▧',
}

export function Workspace({ person, signOut }: { person: Person; signOut: () => void }) {
  const [page, setPage] = useState(person.role === 'super' ? 'Organizations' : 'Overview')
  const [claim, setClaim] = useState('')
  const [products, setProducts] = useState<ProductView[]>([])
  const [error, setError] = useState('')
  const nav =
    person.role === 'super'
      ? ['Organizations']
      : [
          'Overview',
          'Claims',
          ...(person.role === 'admin' ? ['Products'] : []),
          'Reports',
          'Notifications',
        ]
  async function refresh() {
    const items = await api<ProductView[]>('/products')
    setProducts(items)
    return items
  }
  useEffect(() => {
    if (person.role !== 'super') void refresh().catch((error) => setError(error.message))
  }, [person.role])
  const open = (id: string) => {
    setPage('Claims')
    setClaim(id)
    window.scrollTo(0, 0)
  }
  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        <div className="tenant">
          <span className="tenant-icon">{(person.organization ?? 'Platform')[0]}</span>
          <span>
            <strong>{person.organization ?? 'Platform administration'}</strong>
            <small>{roles[person.role]}</small>
          </span>
        </div>
        <nav aria-label="Workspace">
          {nav.map((name) => (
            <button
              key={name}
              className={page === name ? 'active' : ''}
              aria-current={page === name ? 'page' : undefined}
              onClick={() => {
                setPage(name)
                setClaim('')
              }}
            >
              <span aria-hidden="true">{symbols[name]}</span>
              {name}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-profile">
            <span className="profile-avatar" aria-hidden="true">
              {person.name
                .split(/\s+/)
                .slice(0, 2)
                .map((name) => name[0])
                .join('')}
            </span>
            <div>
              <strong>{person.name}</strong>
              <small>{person.email}</small>
            </div>
          </div>
          <button className="quiet" onClick={signOut}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="workspace">
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
        {claim ? (
          <ClaimDetail key={claim} id={claim} person={person} back={() => setClaim('')} />
        ) : page === 'Overview' || page === 'Reports' ? (
          <Overview key={page} products={products} open={open} report={page === 'Reports'} />
        ) : page === 'Claims' ? (
          <ClaimList products={products} person={person} open={open} />
        ) : page === 'Products' ? (
          <Products items={products} refresh={refresh} />
        ) : page === 'Organizations' ? (
          <Organizations />
        ) : (
          <Notifications open={open} />
        )}
      </main>
    </div>
  )
}

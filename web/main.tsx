import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ApiError, api, getToken, setToken } from './api'
import { Workspace } from './components/Workspace'
import { Login } from './pages/Login'
import type { Person } from './types'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/plus-jakarta-sans'
import './style.css'

function App() {
  const [person, setPerson] = useState<Person>()
  const [loading, setLoading] = useState(!!getToken())
  async function load() {
    setPerson(await api<Person>('/me'))
  }
  useEffect(() => {
    if (getToken())
      void load()
        .catch((error) => {
          if (error instanceof ApiError && error.status === 401) setToken(null)
        })
        .finally(() => setLoading(false))
  }, [])
  async function signOut() {
    try {
      await api('/logout', 'POST')
    } finally {
      setToken(null)
      setPerson(undefined)
    }
  }
  if (loading) return <p className="workspace">Opening your workspace…</p>
  return person ? (
    <Workspace
      person={person}
      signOut={() => {
        void signOut().catch(() => undefined)
      }}
    />
  ) : (
    <Login onLogin={load} />
  )
}
createRoot(document.getElementById('root')!).render(<App />)

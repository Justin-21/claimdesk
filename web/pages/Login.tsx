import { useState, type FormEvent } from 'react'
import { api, setToken } from '../api'
import { Brand } from '../components/ui'
import { roles } from '../types'

export function Login({ onLogin }: { onLogin: () => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function signIn(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await api<{ token: string }>('/login', 'POST', { email, password })
      setToken(result.token)
      await onLogin()
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="login">
      <div className="login-intro">
        <Brand />
        <h1>Insurance claims workspace</h1>
        <p>Configure products, submit evidence and track claims through each review stage.</p>
        <div className="login-decoration" aria-hidden="true">
          ✓
        </div>
      </div>
      <div className="login-side">
        <form className="stack login-form" onSubmit={signIn}>
          <div>
            <h2>Sign in</h2>
            <p className="muted">Enter your workspace credentials.</p>
          </div>
          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
          <label>
            Email address
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <details>
            <summary>Demo accounts</summary>
            <div className="row">
              {['admin', 'officer', 'reviewer', 'customer', 'super'].map((role) => (
                <button
                  type="button"
                  className="secondary"
                  key={role}
                  onClick={() => {
                    setEmail(role === 'super' ? 'super@demo.example' : role + '@aster.example')
                    setPassword('ClaimdeskDemo!')
                  }}
                >
                  {roles[role as keyof typeof roles]}
                </button>
              ))}
            </div>
          </details>
        </form>
      </div>
    </main>
  )
}

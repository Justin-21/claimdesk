export const getToken = () => sessionStorage.getItem('claimdesk-token')
export function setToken(token: string | null) {
  if (token) sessionStorage.setItem('claimdesk-token', token)
  else sessionStorage.removeItem('claimdesk-token')
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public errors?: Record<string, string>
  ) {
    super(message)
  }
}
export async function api<T = unknown>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const headers = new Headers()
  const token = getToken()
  if (token) headers.set('Authorization', 'Bearer ' + token)
  if (data !== undefined && !(data instanceof FormData))
    headers.set('Content-Type', 'application/json')
  const response = await fetch('/api' + path, {
    method,
    headers,
    body: data instanceof FormData ? data : data === undefined ? undefined : JSON.stringify(data),
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new ApiError(body.message ?? 'Request failed', response.status, body.errors)
  }
  if (response.status === 204) return undefined as T
  return response.json()
}
export async function download(path: string, name: string) {
  const response = await fetch('/api' + path, {
    headers: { Authorization: 'Bearer ' + getToken() },
  })
  if (!response.ok) throw new Error('Could not download this file')
  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

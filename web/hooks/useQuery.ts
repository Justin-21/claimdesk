import { useEffect, useState } from 'react'
import { api } from '../api'

export function useQuery<T>(path: string) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    setError('')
    setData(undefined)
    void api<T>(path)
      .then((value) => {
        if (active) setData(value)
      })
      .catch((error) => {
        if (active) setError(error.message)
      })
    return () => {
      active = false
    }
  }, [path])
  return { data, error }
}

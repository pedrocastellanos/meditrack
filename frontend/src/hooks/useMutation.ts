import { useCallback, useRef, useState } from 'react'

export function useMutation<TArgs extends unknown[], TResult>(operation: (...args: TArgs) => Promise<TResult>) {
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const pendingRef = useRef(false)

  const mutateAsync = useCallback(async (...args: TArgs): Promise<TResult> => {
    if (pendingRef.current) throw new Error('La operación ya está en curso')
    pendingRef.current = true
    setIsPending(true)
    setError(null)
    try {
      return await operation(...args)
    } catch (cause) {
      setError(cause)
      throw cause
    } finally {
      pendingRef.current = false
      setIsPending(false)
    }
  }, [operation])

  const reset = useCallback(() => setError(null), [])
  return { mutateAsync, isPending, error, pendingRef, reset }
}

const MAX_ATTEMPTS = 5
const WINDOW_MS = 15 * 60 * 1000
interface AttemptWindow { count: number; expiresAt: number }
const attempts = new Map<string, AttemptWindow>()

export function isLoginBlocked(key: string, now = Date.now()): boolean {
  const record = attempts.get(key)
  if (!record || record.expiresAt <= now) { attempts.delete(key); return false }
  return record.count >= MAX_ATTEMPTS
}

export function recordLoginFailure(key: string, now = Date.now()) {
  const current = attempts.get(key)
  if (!current || current.expiresAt <= now) attempts.set(key, { count: 1, expiresAt: now + WINDOW_MS })
  else attempts.set(key, { ...current, count: current.count + 1 })
}

export function resetLoginFailures(key: string) { attempts.delete(key) }

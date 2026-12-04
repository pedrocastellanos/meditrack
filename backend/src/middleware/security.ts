import type { Request, RequestHandler, Response } from 'express'

interface RateLimitOptions {
  windowMs: number
  limit: number
  skip?: (request: Request) => boolean
  skipSuccessfulRequests?: boolean
  maxKeys?: number
}

interface RateBucket {
  count: number
  resetAt: number
}

export function createRateLimiter({
  windowMs,
  limit,
  skip,
  skipSuccessfulRequests = false,
  maxKeys = 10_000
}: RateLimitOptions): RequestHandler {
  const buckets = new Map<string, RateBucket>()

  return (req, res, next) => {
    if (skip?.(req)) { next(); return }
    const now = Date.now()
    const key = req.ip || req.socket.remoteAddress || 'unknown'
    let bucket = buckets.get(key)
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs }
      buckets.set(key, bucket)
    }

    if (buckets.size > maxKeys) {
      for (const [candidate, entry] of buckets) {
        if (entry.resetAt <= now) buckets.delete(candidate)
      }
      while (buckets.size > maxKeys) buckets.delete(buckets.keys().next().value as string)
    }

    const remaining = Math.max(0, limit - bucket.count)
    res.setHeader('RateLimit-Limit', limit)
    res.setHeader('RateLimit-Remaining', remaining)
    res.setHeader('RateLimit-Reset', Math.ceil((bucket.resetAt - now) / 1000))

    if (bucket.count >= limit) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))
      res.setHeader('Retry-After', retryAfter)
      res.status(429).json({
        codigo: 'RATE_LIMITED',
        mensaje: 'Demasiadas solicitudes; inténtalo más tarde',
        detalles: []
      })
      return
    }

    bucket.count += 1
    res.setHeader('RateLimit-Remaining', Math.max(0, limit - bucket.count))
    if (skipSuccessfulRequests) {
      const finish = () => {
        if (res.statusCode < 400) bucket!.count = Math.max(0, bucket!.count - 1)
      }
      res.once('finish', finish)
    }
    next()
  }
}

export const securityHeaders: RequestHandler = (req, res: Response, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
  )
  if (process.env.NODE_ENV === 'production' && req.secure) {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains')
  }
  next()
}

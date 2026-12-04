import type { RequestHandler } from 'express'

export const errorContract: RequestHandler = (_req, res, next) => {
  const sendJson = res.json.bind(res)
  const statusCode = () => {
    if (res.statusCode === 400) return 'VALIDATION_ERROR'
    if (res.statusCode === 401) return 'UNAUTHENTICATED'
    if (res.statusCode === 403) return 'FORBIDDEN'
    if (res.statusCode === 404) return 'NOT_FOUND'
    if (res.statusCode === 409) return 'CONFLICT'
    if (res.statusCode === 413) return 'PAYLOAD_TOO_LARGE'
    if (res.statusCode === 422) return 'BUSINESS_RULE'
    return `HTTP_${res.statusCode}`
  }
  res.json = ((body: unknown) => {
    if (res.statusCode >= 400 && body && typeof body === 'object' && 'error' in body) {
      const legacy = body as { error?: unknown; details?: unknown[]; detalles?: unknown[]; codigo?: string }
      return sendJson({
        codigo: legacy.codigo ?? statusCode(),
        mensaje: typeof legacy.error === 'string' ? legacy.error : 'Error en la solicitud',
        detalles: legacy.detalles ?? legacy.details ?? []
      })
    }
    return sendJson(body)
  }) as typeof res.json
  next()
}

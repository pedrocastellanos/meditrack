export type ErrorDetails = unknown[]

const defaultCode = (status: number) => {
  if (status === 400) return 'VALIDATION_ERROR'
  if (status === 401) return 'UNAUTHENTICATED'
  if (status === 403) return 'FORBIDDEN'
  if (status === 404) return 'NOT_FOUND'
  if (status === 409) return 'CONFLICT'
  if (status === 413) return 'PAYLOAD_TOO_LARGE'
  if (status === 422) return 'BUSINESS_RULE'
  return status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'
}

export class AppError extends Error {
  readonly status: number
  readonly codigo: string
  readonly detalles: ErrorDetails

  constructor(status: number, mensaje: string, codigo = defaultCode(status), detalles: ErrorDetails = []) {
    super(mensaje)
    this.name = 'AppError'
    this.status = status
    this.codigo = codigo
    this.detalles = detalles
  }
}

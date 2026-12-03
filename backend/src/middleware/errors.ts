import type { ErrorRequestHandler, RequestHandler } from 'express'
import { ZodError } from 'zod'

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' })
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: 'Datos inválidos', details: error.issues.map(({ path, code, message }) => ({ path, code, message })) })
    return
  }
  if (error?.code === 'P2025') {
    res.status(404).json({ error: 'Recurso no encontrado' })
    return
  }
  if (error?.code === 'P2002') {
    res.status(409).json({ error: 'Ya existe un registro con ese nombre o código' })
    return
  }
  if (error?.code === 'P2003') {
    res.status(409).json({ error: 'No se puede eliminar el registro porque está asociado a operaciones históricas' })
    return
  }
  if (error?.status === 422) {
    res.status(422).json({ error: error.message })
    return
  }
  if (error?.status >= 400 && error?.status < 500) {
    res.status(error.status).json({ error: error.message })
    return
  }
  console.error(error)
  res.status(500).json({ error: 'Error interno del servidor' })
}

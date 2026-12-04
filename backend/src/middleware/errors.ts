import { Prisma } from '@prisma/client'
import type { ErrorRequestHandler, RequestHandler } from 'express'
import { ZodError } from 'zod'
import { AppError } from '../errors/AppError.js'

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ codigo: 'NOT_FOUND', mensaje: 'Ruta no encontrada', detalles: [] })
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof AppError) {
    res.status(error.status).json({ codigo: error.codigo, mensaje: error.message, detalles: error.detalles })
    return
  }
  if (error instanceof ZodError) {
    res.status(400).json({
      codigo: 'VALIDATION_ERROR',
      mensaje: 'Datos inválidos',
      detalles: error.issues.map(({ path, code, message }) => ({ path, code, message }))
    })
    return
  }
  if (error && typeof error === 'object' && 'type' in error && error.type === 'entity.parse.failed') {
    res.status(400).json({ codigo: 'INVALID_JSON', mensaje: 'El JSON enviado no es válido', detalles: [] })
    return
  }
  if (error && typeof error === 'object' && 'type' in error && error.type === 'entity.too.large') {
    res.status(413).json({ codigo: 'PAYLOAD_TOO_LARGE', mensaje: 'El cuerpo de la solicitud es demasiado grande', detalles: [] })
    return
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2025') {
      res.status(404).json({ codigo: 'NOT_FOUND', mensaje: 'Recurso no encontrado', detalles: [] })
      return
    }
    if (error.code === 'P2002') {
      res.status(409).json({ codigo: 'UNIQUE_CONSTRAINT', mensaje: 'El registro entra en conflicto con una restricción de unicidad', detalles: [] })
      return
    }
    if (error.code === 'P2003') {
      res.status(409).json({ codigo: 'RELATED_RECORDS', mensaje: 'No se puede modificar el registro porque está asociado a otros registros', detalles: [] })
      return
    }
  }
  console.error(error)
  res.status(500).json({ codigo: 'INTERNAL_ERROR', mensaje: 'Error interno del servidor', detalles: [] })
}

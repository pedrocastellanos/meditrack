import { createHash } from 'node:crypto'
import type { RequestHandler } from 'express'
import { prisma } from '../lib/prisma.js'
import { hasPermission } from '../auth/roles.js'

export interface AuthenticatedUser {
  id: string
  nombre: string
  email: string
  rol: string
  sucursalId?: string | null
}

export const SESSION_COOKIE = 'meditrack_session'
export const hashSessionToken = (token: string) => createHash('sha256').update(token).digest('hex')

export const authenticate: RequestHandler = async (req, res, next) => {
  const token = req.cookies?.[SESSION_COOKIE]
  if (!token) { res.status(401).json({ error: 'Autenticación requerida' }); return }
  const session = await prisma.sesion.findUnique({ where: { tokenHash: hashSessionToken(token) }, include: { usuario: true } })
  if (!session || session.expiraEn <= new Date() || !session.usuario.activo) {
    if (session) await prisma.sesion.delete({ where: { id: session.id } })
    res.clearCookie(SESSION_COOKIE)
    res.status(401).json({ error: 'Sesión inválida o expirada' })
    return
  }
  res.locals.user = { id: session.usuario.id, nombre: session.usuario.nombre, email: session.usuario.email, rol: session.usuario.rol, sucursalId: session.usuario.sucursalId } satisfies AuthenticatedUser
  next()
}

export function requirePermission(permission: string): RequestHandler {
  return (_req, res, next) => {
    const user = res.locals.user as AuthenticatedUser | undefined
    if (!user) { res.status(401).json({ error: 'Autenticación requerida' }); return }
    if (!hasPermission(user.rol, permission)) { res.status(403).json({ error: 'No tienes permiso para realizar esta acción' }); return }
    next()
  }
}

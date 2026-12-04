import { Router } from 'express'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { audit } from '../auth/audit.js'
import { ROLES } from '../auth/roles.js'
import { authenticate, hashSessionToken, requirePermission, SESSION_COOKIE } from '../middleware/auth.js'
import { isLoginBlocked, recordLoginFailure, resetLoginFailures } from '../auth/loginThrottle.js'

export const authRouter = Router()
const SESSION_DAYS = Number(process.env.SESSION_DAYS || 12)
const cookieOptions = () => ({ httpOnly: true, sameSite: 'strict' as const, secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 })

authRouter.post('/login', async (req, res, next) => {
  const rateKey = req.ip || req.socket.remoteAddress || 'unknown'
  if (isLoginBlocked(rateKey)) { res.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.' }); return }
  next()
}, async (req, res) => {
  const data = z.object({ email: z.string().email().transform(v => v.toLowerCase()), password: z.string().min(1) }).parse(req.body)
  const user = await prisma.usuario.findUnique({ where: { email: data.email } })
  if (!user || !user.activo || !await bcrypt.compare(data.password, user.passwordHash)) {
    recordLoginFailure(req.ip || req.socket.remoteAddress || 'unknown')
    res.status(401).json({ error: 'Correo o contraseña incorrectos' }); return
  }
  resetLoginFailures(req.ip || req.socket.remoteAddress || 'unknown')
  const token = randomBytes(32).toString('base64url')
  const expiraEn = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000)
  await prisma.sesion.create({ data: { tokenHash: hashSessionToken(token), usuarioId: user.id, expiraEn } })
  res.cookie(SESSION_COOKIE, token, cookieOptions())
  await audit(user.id, 'LOGIN', 'Sesion', undefined, undefined, req.ip)
  res.json({ user: { id: user.id, nombre: user.nombre, email: user.email, rol: user.rol, sucursalId: user.sucursalId } })
})

authRouter.get('/me', authenticate, (req, res) => res.json({ user: res.locals.user }))

authRouter.post('/logout', authenticate, async (req, res) => {
  const token = req.cookies?.[SESSION_COOKIE]
  const user = res.locals.user as { id: string }
  if (token) await prisma.sesion.deleteMany({ where: { tokenHash: hashSessionToken(token) } })
  await audit(user.id, 'LOGOUT', 'Sesion', undefined, undefined, req.ip)
  res.clearCookie(SESSION_COOKIE, cookieOptions())
  res.status(204).end()
})

authRouter.get('/sessions', authenticate, async (req, res) => {
  const user = res.locals.user as { id: string; rol: string }
  const targetUser = user.rol === 'ADMIN' && typeof req.query.usuarioId === 'string' ? req.query.usuarioId : user.id
  const currentToken = req.cookies?.[SESSION_COOKIE]
  const sessions = await prisma.sesion.findMany({ where: { usuarioId: targetUser, expiraEn: { gt: new Date() } }, select: { id: true, createdAt: true, expiraEn: true, tokenHash: true }, orderBy: { createdAt: 'desc' } })
  res.json(sessions.map(({ tokenHash, ...session }) => ({ ...session, actual: tokenHash === hashSessionToken(currentToken || '') })))
})

authRouter.delete('/sessions/:id', authenticate, async (req, res) => {
  const user = res.locals.user as { id: string; rol: string }
  const session = await prisma.sesion.findUnique({ where: { id: String(req.params.id) } })
  if (!session) { res.status(404).json({ error: 'Sesión no encontrada' }); return }
  if (session.usuarioId !== user.id && user.rol !== 'ADMIN') { res.status(403).json({ error: 'No puedes revocar esta sesión' }); return }
  await prisma.sesion.delete({ where: { id: session.id } })
  await audit(user.id, 'REVOKE', 'Sesion', session.id, session.usuarioId, req.ip)
  res.status(204).end()
})

authRouter.post('/password', authenticate, async (req, res) => {
  const input = z.object({ actual: z.string().min(1), nueva: z.string().min(12) }).parse(req.body)
  const user = res.locals.user as { id: string }
  const account = await prisma.usuario.findUniqueOrThrow({ where: { id: user.id } })
  if (!await bcrypt.compare(input.actual, account.passwordHash)) { res.status(400).json({ error: 'La contraseña actual no coincide' }); return }
  await prisma.usuario.update({ where: { id: account.id }, data: { passwordHash: await bcrypt.hash(input.nueva, 12) } })
  await prisma.sesion.deleteMany({ where: { usuarioId: account.id } })
  await audit(user.id, 'PASSWORD_CHANGE', 'Usuario', user.id, undefined, req.ip)
  res.clearCookie(SESSION_COOKIE, cookieOptions())
  res.status(204).end()
})

authRouter.get('/users', authenticate, requirePermission('users:manage'), async (_req, res) => {
  const users = await prisma.usuario.findMany({ select: { id: true, nombre: true, email: true, rol: true, activo: true, sucursalId: true, createdAt: true }, orderBy: { nombre: 'asc' } })
  res.json(users)
})

authRouter.post('/users', authenticate, requirePermission('users:manage'), async (req, res) => {
  const data = z.object({ nombre: z.string().trim().min(2), email: z.string().email().transform(v => v.toLowerCase()), password: z.string().min(12), rol: z.enum(ROLES), sucursalId: z.string().optional() }).parse(req.body)
  const { password, ...profile } = data
  if (profile.sucursalId && !await prisma.sucursal.findFirst({ where: { id: profile.sucursalId, activa: true } })) { res.status(400).json({ error: 'Sucursal inválida' }); return }
  const user = await prisma.usuario.create({ data: { ...profile, passwordHash: await bcrypt.hash(password, 12) }, select: { id: true, nombre: true, email: true, rol: true, activo: true, sucursalId: true, createdAt: true } })
  await audit((res.locals.user as { id: string }).id, 'CREATE', 'Usuario', user.id, user.rol, req.ip)
  res.status(201).json(user)
})

authRouter.patch('/users/:id', authenticate, requirePermission('users:manage'), async (req, res) => {
  const data = z.object({ nombre: z.string().trim().min(2).optional(), rol: z.enum(ROLES).optional(), activo: z.boolean().optional(), password: z.string().min(12).optional(), sucursalId: z.string().nullable().optional() }).refine(v => Object.keys(v).length > 0).parse(req.body)
  const actor = res.locals.user as { id: string }
  const userId = String(req.params.id)
  if (actor.id === userId && data.activo === false) { res.status(400).json({ error: 'No puedes desactivar tu propia cuenta' }); return }
  const current = await prisma.usuario.findUnique({ where: { id: userId } })
  if (!current) { res.status(404).json({ error: 'Usuario no encontrado' }); return }
  if (data.sucursalId && !await prisma.sucursal.findFirst({ where: { id: data.sucursalId, activa: true } })) { res.status(400).json({ error: 'Sucursal inválida' }); return }
  const leavesAdmin = current.rol === 'ADMIN' && current.activo && (data.rol && data.rol !== 'ADMIN' || data.activo === false)
  if (leavesAdmin && await prisma.usuario.count({ where: { rol: 'ADMIN', activo: true } }) <= 1) { res.status(409).json({ error: 'Debe permanecer al menos un administrador activo' }); return }
  const updated = await prisma.usuario.update({ where: { id: current.id }, data: { nombre: data.nombre, rol: data.rol, activo: data.activo, sucursalId: data.sucursalId, ...(data.password ? { passwordHash: await bcrypt.hash(data.password, 12) } : {}) }, select: { id: true, nombre: true, email: true, rol: true, activo: true, sucursalId: true, createdAt: true } })
  await audit(actor.id, 'UPDATE', 'Usuario', updated.id, JSON.stringify({ rol: data.rol, activo: data.activo }), req.ip)
  if (data.password || data.rol || data.activo === false) await prisma.sesion.deleteMany({ where: { usuarioId: updated.id } })
  res.json(updated)
})

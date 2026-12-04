import express from 'express'
import cors from 'cors'
import { medicamentosRouter } from './routes/medicamentos.js'
import { dashboardRouter } from './routes/dashboard.js'
import { errorHandler, notFound } from './middleware/errors.js'
import cookieParser from 'cookie-parser'
import { authRouter } from './routes/auth.js'
import { authenticate } from './middleware/auth.js'
import { posRouter } from './routes/pos.js'
import { reportesRouter } from './routes/reportes.js'
import { catalogoRouter } from './routes/catalogo.js'
import { adminRouter } from './routes/admin.js'
import { prisma } from './lib/prisma.js'
import { errorContract } from './middleware/errorContract.js'
import { createRateLimiter, securityHeaders } from './middleware/security.js'

export const app = express()
const configuredOrigins = (process.env.CORS_ORIGIN ?? '').split(',').map(origin => origin.trim()).filter(Boolean)
if (configuredOrigins.includes('*')) throw new Error('CORS_ORIGIN no admite el comodín *; especifica los orígenes exactos')
const allowedOrigins = configuredOrigins.length ? configuredOrigins : ['http://localhost:5173']
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)
app.use(cors({ origin: allowedOrigins, credentials: true }))
app.use(securityHeaders)
app.use('/api', createRateLimiter({ windowMs: 15 * 60 * 1000, limit: 600, skip: req => req.path === '/health' }))
app.use('/api/auth/login', createRateLimiter({ windowMs: 15 * 60 * 1000, limit: 10, skipSuccessfulRequests: true }))
app.use('/api', createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 180,
  skip: req => !['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)
}))
app.use(express.json({ limit: '100kb' }))
app.use(cookieParser())
app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    res.json({ status: 'ok', database: 'ok' })
  } catch {
    res.status(503).json({ status: 'error', database: 'unavailable' })
  }
})
app.use(errorContract)
app.use('/api/auth', authRouter)
app.use('/api', authenticate)
app.use('/api/medicamentos', medicamentosRouter)
app.use('/api/pos', posRouter)
app.use('/api/reportes', reportesRouter)
app.use('/api', catalogoRouter)
app.use('/api/admin', adminRouter)
app.use('/api', dashboardRouter)
app.use(notFound)
app.use(errorHandler)

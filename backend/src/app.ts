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

export const app = express()
const allowedOrigins = process.env.CORS_ORIGIN?.split(',').map(origin => origin.trim()).filter(Boolean) ?? ['http://localhost:5173']
app.use(cors({ origin: allowedOrigins, credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }))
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

import { Router } from 'express'
import { requirePermission } from '../middleware/auth.js'
import { branchForUser } from '../branches/default.js'
import { obtenerAlertasInventario } from '../services/alertasService.js'
import { obtenerMetricasDashboard } from '../services/dashboardService.js'

export const dashboardRouter = Router()

dashboardRouter.get('/alertas', requirePermission('inventory:read'), async (_req, res) => {
  const user = res.locals.user as { rol: string; sucursalId?: string | null }
  const branch = user.rol !== 'ADMIN' ? await branchForUser(user) : null
  res.json(await obtenerAlertasInventario(branch?.id, user.rol === 'ADMIN'))
})

dashboardRouter.get('/dashboard', requirePermission('reports:all'), async (_req, res) => {
  const user = res.locals.user as { rol: string; sucursalId?: string | null }
  const branch = user.rol !== 'ADMIN' ? await branchForUser(user) : null
  res.json(await obtenerMetricasDashboard(branch?.id))
})

import { Router } from 'express'
import { z } from 'zod'
import { medicamentoCreateSchema, medicamentoUpdateSchema } from '@meditrack/shared'
import { requirePermission } from '../middleware/auth.js'
import { registrarMovimiento } from '../services/movimientosService.js'
import {
  actualizarMedicamento,
  archivarMedicamento,
  crearMedicamento,
  listarMedicamentos,
  listarMovimientos,
  obtenerMedicamento
} from '../services/medicamentosService.js'

export const medicamentosRouter = Router()
const idParam = z.object({ id: z.string().min(1) })

medicamentosRouter.get('/', requirePermission('inventory:read'), async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search : undefined
  const categoria = typeof req.query.categoria === 'string' ? req.query.categoria : undefined
  const user = res.locals.user
  res.json(await listarMedicamentos(user, { search, categoria }))
})

medicamentosRouter.get('/:id', requirePermission('inventory:read'), async (req, res) => {
  const { id } = idParam.parse(req.params)
  res.json(await obtenerMedicamento(id, res.locals.user))
})

medicamentosRouter.get('/:id/movimientos', requirePermission('inventory:read'), async (req, res) => {
  const { id } = idParam.parse(req.params)
  const query = z.object({
    page: z.coerce.number().int().min(0).default(0),
    pageSize: z.coerce.number().int().min(1).max(100).default(50)
  }).parse(req.query)
  res.json(await listarMovimientos(id, query.page, query.pageSize, res.locals.user))
})

medicamentosRouter.post('/', requirePermission('inventory:create'), async (req, res) => {
  const input = medicamentoCreateSchema.parse(req.body)
  res.status(201).json(await crearMedicamento(input, res.locals.user))
})

medicamentosRouter.put('/:id', requirePermission('inventory:update'), async (req, res) => {
  const { id } = idParam.parse(req.params)
  const input = medicamentoUpdateSchema.parse(req.body)
  res.json(await actualizarMedicamento(id, input, res.locals.user))
})

medicamentosRouter.delete('/:id', requirePermission('inventory:delete'), async (req, res) => {
  const { id } = idParam.parse(req.params)
  const user = res.locals.user as { id: string; rol: string; sucursalId?: string | null }
  await archivarMedicamento(id, user)
  res.status(204).end()
})

medicamentosRouter.post('/:id/movimientos', async (req, res) => {
  const { id } = idParam.parse(req.params)
  const data = z.object({
    tipo: z.enum(['entrada', 'salida']),
    cantidad: z.number().int().positive().max(2_000_000_000),
    motivo: z.enum([
      'Compra a proveedor',
      'Devolución de cliente',
      'Ajuste de inventario',
      'Venta',
      'Producto vencido',
      'Producto dañado',
      'Devolución a proveedor'
    ]),
    observacion: z.string().trim().max(500).optional(),
    sucursalId: z.string().optional(),
    loteId: z.string().optional()
  }).parse(req.body)
  const user = res.locals.user as { id: string; rol: string; sucursalId?: string | null }
  const movement = await registrarMovimiento(id, data, user)
  res.status(201).json(movement)
})

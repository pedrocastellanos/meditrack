import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requirePermission } from '../middleware/auth.js'
import { branchForUser, ensureDefaultBranch } from '../branches/default.js'

export const medicamentosRouter = Router()
const idParam = z.object({ id: z.string().min(1) })
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}, 'Fecha inválida')
const medicamentoData = z.object({
  nombre: z.string().trim().min(1), principioActivo: z.string().trim().min(1),
  categoria: z.string().trim().min(1), presentacion: z.string().trim().min(1),
  laboratorio: z.string().trim().min(1), precioCompra: z.number().nonnegative().default(0),
  precioVenta: z.number().nonnegative().default(0), stock: z.number().int().nonnegative(),
  stockMinimo: z.number().int().nonnegative(), fechaVencimiento: isoDate,
  lote: z.string().trim().min(1), requiereReceta: z.boolean(),
  ubicacion: z.string().default(''), notas: z.string().default(''), codigoBarras: z.preprocess(value => value === '' ? null : value, z.string().trim().nullable().optional())
})
const includeHistory = { historialMovimientos: { orderBy: { fecha: 'desc' as const } } }
const withLots = (sucursalId?: string) => ({
  ...includeHistory,
  lotes: { where: { cantidad: { gt: 0 }, ...(sucursalId ? { sucursalId } : {}) }, orderBy: [{ fechaVencimiento: 'asc' as const }, { createdAt: 'asc' as const }] }
})

medicamentosRouter.get('/', requirePermission('inventory:read'), async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : ''
  const categoria = typeof req.query.categoria === 'string' ? req.query.categoria : undefined
  const user = res.locals.user as { rol: string; sucursalId?: string | null }
  const branch = user.rol !== 'ADMIN' ? await branchForUser(user) : null
  let medicamentos = await prisma.medicamento.findMany({
    where: {
      ...(categoria ? { categoria } : {}),
      ...(search ? { OR: [
        { nombre: { contains: search } }, { principioActivo: { contains: search } }, { codigoBarras: { contains: search } },
        { categoria: { contains: search } }, { laboratorio: { contains: search } }, { lote: { contains: search } }
      ] } : {})
    },
    include: withLots(branch?.id),
    orderBy: { nombre: 'asc' }
  })
  if (branch) {
    const stocks = await prisma.stockSucursal.findMany({ where: { sucursalId: branch.id }, select: { medicamentoId: true, cantidad: true } })
    const stockByProduct = new Map(stocks.map(stock => [stock.medicamentoId, stock.cantidad]))
    medicamentos = medicamentos.map(m => ({ ...m, stock: stockByProduct.get(m.id) ?? 0, fechaVencimiento: m.lotes[0]?.fechaVencimiento ?? m.fechaVencimiento, historialMovimientos: m.historialMovimientos.filter(movement => movement.sucursalId === branch.id) }))
  }
  res.json(medicamentos.map(({ lotes, ...medicamento }) => user.rol === 'ADMIN' ? medicamento : (({ precioCompra: _cost, ...publicData }) => publicData)(medicamento)))
})

medicamentosRouter.get('/:id', requirePermission('inventory:read'), async (req, res) => {
  const { id } = idParam.parse(req.params)
  const user = res.locals.user as { rol: string; sucursalId?: string | null }
  const branch = user.rol !== 'ADMIN' ? await branchForUser(user) : null
  const medicamento = await prisma.medicamento.findUnique({ where: { id }, include: withLots(branch?.id) })
  if (!medicamento) { res.status(404).json({ error: 'Medicamento no encontrado' }); return }
  if (branch) {
    const stock = await prisma.stockSucursal.findUnique({ where: { medicamentoId_sucursalId: { medicamentoId: id, sucursalId: branch.id } } })
    const { precioCompra: _cost, lotes, ...publicData } = medicamento
    res.json({ ...publicData, stock: stock?.cantidad ?? 0, fechaVencimiento: lotes[0]?.fechaVencimiento ?? medicamento.fechaVencimiento, historialMovimientos: medicamento.historialMovimientos.filter(movement => movement.sucursalId === branch.id) })
    return
  }
  const { lotes, ...publicData } = medicamento
  res.json({ ...publicData, fechaVencimiento: lotes[0]?.fechaVencimiento ?? medicamento.fechaVencimiento })
})

medicamentosRouter.post('/', requirePermission('inventory:create'), async (req, res) => {
  const parsed = medicamentoData.parse(req.body)
  const user = res.locals.user as { id: string; rol: string }
  const data = user.rol === 'ADMIN' ? parsed : { ...parsed, precioCompra: 0, precioVenta: 0, stock: 0 }
  const branch = await ensureDefaultBranch()
  const branches = await prisma.sucursal.findMany({ where: { activa: true }, select: { id: true } })
  const medicamento = await prisma.$transaction(async tx => {
    const created = await tx.medicamento.create({
      data: { ...data, id: `med-${randomUUID()}`, fechaRegistro: new Date().toISOString() },
      include: includeHistory
    })
    await tx.stockSucursal.createMany({ data: branches.map(item => ({ medicamentoId: created.id, sucursalId: item.id, cantidad: item.id === branch.id ? created.stock : 0 })) })
    if (user.rol === 'ADMIN' && created.stock > 0) {
      const lot = await tx.lote.create({ data: { codigo: created.lote, medicamentoId: created.id, sucursalId: branch.id, cantidad: created.stock, fechaVencimiento: created.fechaVencimiento, costoUnitario: created.precioCompra } })
      await tx.movimiento.create({ data: { id: `mov-${randomUUID()}`, medicamentoId: created.id, sucursalId: branch.id, usuarioId: user.id, loteId: lot.id, tipo: 'entrada', cantidad: created.stock, motivo: 'Stock inicial', fecha: new Date().toISOString(), stockResultante: created.stock } })
    }
    await tx.auditoria.create({ data: { usuarioId: user.id, accion: 'CREATE', entidad: 'Medicamento', entidadId: created.id } })
    return created
  })
  res.status(201).json(medicamento)
})

medicamentosRouter.put('/:id', requirePermission('inventory:update'), async (req, res) => {
  const { id } = idParam.parse(req.params)
  const data = medicamentoData.partial().parse(req.body)
  const user = res.locals.user as { id: string; rol: string }
  if (user.rol === 'ALMACENERO' && ('precioCompra' in data || 'precioVenta' in data)) {
    res.status(403).json({ error: 'El almacenero no puede modificar precios ni costos' }); return
  }
  if ('stock' in data) { res.status(400).json({ error: 'El stock se modifica mediante movimientos o recepción de compras' }); return }
  if (Object.keys(data).length === 0) { res.status(400).json({ error: 'Debe enviar al menos un campo' }); return }
  const current = await prisma.medicamento.findUnique({ where: { id } })
  if (!current) { res.status(404).json({ error: 'Medicamento no encontrado' }); return }
  const trackedLots = await prisma.lote.findMany({ where: { medicamentoId: id } })
  const changesLot = (data.lote !== undefined && data.lote !== current.lote) || (data.fechaVencimiento !== undefined && data.fechaVencimiento !== current.fechaVencimiento)
  if (changesLot && trackedLots.length > 1) { res.status(409).json({ error: 'Este medicamento tiene varios lotes; edita cada lote desde Abastecimiento' }); return }
  const updated = await prisma.$transaction(async tx => {
    const result = await tx.medicamento.update({ where: { id }, data, include: includeHistory })
    if (trackedLots.length === 1 && data.lote && data.lote !== current.lote) await tx.lote.update({ where: { id: trackedLots[0].id }, data: { codigo: data.lote } })
    if (trackedLots.length === 1 && data.fechaVencimiento && data.fechaVencimiento !== current.fechaVencimiento) await tx.lote.update({ where: { id: trackedLots[0].id }, data: { fechaVencimiento: data.fechaVencimiento } })
    await tx.auditoria.create({ data: { usuarioId: user.id, accion: 'UPDATE', entidad: 'Medicamento', entidadId: id, detalle: JSON.stringify(data) } })
    return result
  })
  res.json(user.rol === 'ADMIN' ? updated : (({ precioCompra: _cost, ...publicData }) => publicData)(updated))
})

medicamentosRouter.delete('/:id', requirePermission('inventory:delete'), async (req, res) => {
  const { id } = idParam.parse(req.params)
  await prisma.medicamento.delete({ where: { id } })
  await prisma.auditoria.create({ data: { usuarioId: (res.locals.user as { id: string }).id, accion: 'DELETE', entidad: 'Medicamento', entidadId: id } })
  res.status(204).end()
})

medicamentosRouter.post('/:id/movimientos', async (req, res, next) => {
  const { id } = idParam.parse(req.params)
  const data = z.object({ tipo: z.enum(['entrada', 'salida']), cantidad: z.number().int().positive(), motivo: z.string().trim().min(1), sucursalId: z.string().optional(), loteId: z.string().optional() }).parse(req.body)
  const user = res.locals.user as { id: string; rol: string; sucursalId?: string | null }
  if (data.tipo === 'entrada' && !['ALMACENERO', 'ADMIN'].includes(user.rol)) { res.status(403).json({ error: 'No tienes permiso para registrar entradas' }); return }
  if (data.tipo === 'salida' && !['ALMACENERO', 'ADMIN'].includes(user.rol)) { res.status(403).json({ error: 'No tienes permiso para registrar salidas' }); return }
  if (user.sucursalId && data.sucursalId && user.sucursalId !== data.sucursalId) { res.status(403).json({ error: 'No tienes acceso a esa sucursal' }); return }
  const { sucursalId: requestedBranchId, ...movementData } = data
  const branch = await branchForUser(user, requestedBranchId)
  const movimiento = await prisma.$transaction(async (tx) => {
    const medicamento = await tx.medicamento.findUnique({ where: { id } })
    if (!medicamento) throw Object.assign(new Error('Medicamento no encontrado'), { code: 'P2025' })
    if (data.tipo === 'salida' && data.cantidad > medicamento.stock) {
      throw Object.assign(new Error('Stock insuficiente'), { status: 422 })
    }
    const stock = await tx.stockSucursal.findUnique({ where: { medicamentoId_sucursalId: { medicamentoId: id, sucursalId: branch.id } } })
    const branchStock = stock?.cantidad ?? 0
    if (movementData.tipo === 'salida' && movementData.cantidad > branchStock) throw Object.assign(new Error('Stock insuficiente en la sucursal'), { status: 422 })
    const knownLots = await tx.lote.findMany({ where: { medicamentoId: id, sucursalId: branch.id }, orderBy: [{ fechaVencimiento: 'asc' }, { createdAt: 'asc' }] })
    const lots = knownLots.filter(lot => lot.cantidad > 0)
    let appliedLotId: string | undefined = movementData.loteId
    if (movementData.tipo === 'entrada' && knownLots.length && !movementData.loteId) throw Object.assign(new Error('Selecciona un lote o registra una recepción de compra'), { status: 422 })
    if (movementData.loteId) {
      const selectedLot = await tx.lote.findFirst({ where: { id: movementData.loteId, medicamentoId: id, sucursalId: branch.id } })
      if (!selectedLot) throw Object.assign(new Error('El lote no pertenece al medicamento y sucursal'), { status: 400 })
      if (movementData.tipo === 'salida') {
        if (selectedLot.fechaVencimiento < new Date().toISOString().slice(0, 10)) throw Object.assign(new Error('No se permite retirar unidades vencidas mediante una salida normal'), { status: 422 })
        if (selectedLot.cantidad < movementData.cantidad) throw Object.assign(new Error('Stock insuficiente en el lote'), { status: 422 })
        await tx.lote.update({ where: { id: selectedLot.id }, data: { cantidad: { decrement: movementData.cantidad } } })
      } else await tx.lote.update({ where: { id: selectedLot.id }, data: { cantidad: { increment: movementData.cantidad } } })
    } else if (movementData.tipo === 'salida' && knownLots.length) {
      let remaining = movementData.cantidad
      const allocatedLots: string[] = []
      const eligible = lots.filter(lot => lot.fechaVencimiento >= new Date().toISOString().slice(0, 10))
      if (eligible.reduce((sum, lot) => sum + lot.cantidad, 0) < remaining) throw Object.assign(new Error('No hay suficientes unidades vigentes por lote'), { status: 422 })
      for (const lot of eligible) {
        if (!remaining) break
        const decrement = Math.min(remaining, lot.cantidad)
        await tx.lote.update({ where: { id: lot.id }, data: { cantidad: { decrement } } })
        allocatedLots.push(lot.id)
        remaining -= decrement
      }
      appliedLotId = allocatedLots.length === 1 ? allocatedLots[0] : undefined
    }
    const stockResultante = movementData.tipo === 'entrada' ? branchStock + movementData.cantidad : branchStock - movementData.cantidad
    if (stock) await tx.stockSucursal.update({ where: { id: stock.id }, data: { cantidad: stockResultante } })
    else await tx.stockSucursal.create({ data: { medicamentoId: id, sucursalId: branch.id, cantidad: stockResultante } })
    const updatedMedication = await tx.medicamento.update({ where: { id }, data: { stock: movementData.tipo === 'entrada' ? { increment: movementData.cantidad } : { decrement: movementData.cantidad } } })
    await tx.auditoria.create({ data: { usuarioId: user.id, accion: movementData.tipo.toUpperCase(), entidad: 'Medicamento', entidadId: id, detalle: `${movementData.cantidad} ${movementData.motivo}` } })
    return tx.movimiento.create({ data: {
      id: `mov-${randomUUID()}`, medicamentoId: id, sucursalId: branch.id, usuarioId: user.id, ...movementData, loteId: appliedLotId,
      fecha: new Date().toISOString(), stockResultante: updatedMedication.stock
    } })
  }).catch(next)
  if (!movimiento) return
  res.status(201).json(movimiento)
})

import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { audit } from '../auth/audit.js'
import { requirePermission } from '../middleware/auth.js'
import { branchForUser } from '../branches/default.js'
import { allocateFefo } from '../pos/rules.js'
import { AppError } from '../errors/AppError.js'
import { calcularEstadosInventario } from '../services/inventoryStates.js'

export const catalogoRouter = Router()
const branchInput = z.object({ nombre: z.string().trim().min(2) })
const validIsoDate = (value: string) => {
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

catalogoRouter.get('/sucursales', async (req, res) => {
  const admin = (res.locals.user as { rol: string }).rol === 'ADMIN'
  const incluirInactivas = admin && req.query.incluirInactivas === 'true'
  const branches = await prisma.sucursal.findMany({ where: incluirInactivas ? {} : { activa: true }, select: { id: true, nombre: true, activa: true }, orderBy: { nombre: 'asc' } })
  const defaultName = process.env.DEFAULT_BRANCH_NAME?.trim() || 'Sucursal Principal'
  res.json(branches.map(branch => ({ ...branch, predeterminada: branch.nombre === defaultName })))
})
catalogoRouter.post('/sucursales', requirePermission('branches:manage'), async (req, res) => {
  const { nombre } = branchInput.parse(req.body)
  const branch = await prisma.sucursal.create({ data: { nombre }, include: { _count: { select: { stock: true } } } })
  const products = await prisma.medicamento.findMany({ where: { archivadoEn: null }, select: { id: true } })
  await prisma.stockSucursal.createMany({ data: products.map(product => ({ medicamentoId: product.id, sucursalId: branch.id, cantidad: 0 })) })
  await audit((res.locals.user as { id: string }).id, 'CREATE', 'Sucursal', branch.id, branch.nombre, req.ip)
  res.status(201).json(branch)
})
catalogoRouter.patch('/sucursales/:id', requirePermission('branches:manage'), async (req, res) => {
  const data = z.object({ nombre: z.string().trim().min(2).optional(), activa: z.boolean().optional() }).refine(v => Object.keys(v).length > 0).parse(req.body)
  const branch = await prisma.sucursal.update({ where: { id: String(req.params.id) }, data })
  await audit((res.locals.user as { id: string }).id, 'UPDATE', 'Sucursal', branch.id, JSON.stringify(data), req.ip)
  res.json(branch)
})

catalogoRouter.get('/transferencias', requirePermission('reports:inventory'), async (req, res) => {
  const user = res.locals.user as { rol: string; sucursalId?: string | null }
  const selectedId = typeof req.query.sucursalId === 'string' ? req.query.sucursalId : undefined
  const branchId = user.rol === 'ADMIN' ? selectedId : (await branchForUser(user, selectedId)).id
  const transfers = await prisma.transferencia.findMany({
    where: branchId ? { OR: [{ origenId: branchId }, { destinoId: branchId }] } : {},
    include: { origen: true, destino: true, usuario: { select: { nombre: true } }, items: { include: { medicamento: { select: { nombre: true } } } } },
    orderBy: { fecha: 'desc' }, take: 250
  })
  res.json(user.rol === 'ADMIN' ? transfers : transfers.map(transfer => ({ ...transfer, items: transfer.items.map(({ costoUnitario: _cost, ...item }) => item) })))
})

catalogoRouter.post('/sucursales/:id/transferencias', requirePermission('inventory:transfer'), async (req, res) => {
  const input = z.object({ destinoId: z.string().min(1), motivo: z.string().trim().min(3).max(500), items: z.array(z.object({ medicamentoId: z.string().min(1), cantidad: z.number().int().positive().max(2_000_000_000) })).min(1).max(500) }).refine(
    value => new Set(value.items.map(item => item.medicamentoId)).size === value.items.length,
    { message: 'Cada medicamento debe aparecer una sola vez', path: ['items'] }
  ).parse(req.body)
  const user = res.locals.user as { id: string; rol: string; sucursalId?: string | null }
  const origin = await branchForUser(user, String(req.params.id))
  const destination = await branchForUser(user, input.destinoId)
  if (origin.id === destination.id) { res.status(400).json({ error: 'El origen y destino deben ser distintos' }); return }
  const transfer = await prisma.$transaction(async tx => {
    const record = await tx.transferencia.create({ data: { origenId: origin.id, destinoId: destination.id, usuarioId: user.id, motivo: input.motivo } })
    for (const item of input.items) {
      const product = await tx.medicamento.findFirst({ where: { id: item.medicamentoId, archivadoEn: null } })
      if (!product) throw new AppError(404, `Medicamento inexistente: ${item.medicamentoId}`)
      const sourceStock = await tx.stockSucursal.findUnique({ where: { medicamentoId_sucursalId: { medicamentoId: product.id, sucursalId: origin.id } } })
      if (!sourceStock || sourceStock.cantidad < item.cantidad) throw new AppError(422, `Stock insuficiente de ${product.nombre} en origen`)
      const knownLots = await tx.lote.findMany({ where: { medicamentoId: product.id, sucursalId: origin.id }, orderBy: [{ fechaVencimiento: 'asc' }, { createdAt: 'asc' }] })
      const activeLots = knownLots.filter(lot => lot.cantidad > 0 && lot.fechaVencimiento >= new Date().toISOString().slice(0, 10))
      const allocations = knownLots.length ? allocateFefo(activeLots, item.cantidad) : [{ lotId: '', quantity: item.cantidad }]
      const destinationStock = await tx.stockSucursal.upsert({
        where: { medicamentoId_sucursalId: { medicamentoId: product.id, sucursalId: destination.id } },
        create: { medicamentoId: product.id, sucursalId: destination.id, cantidad: item.cantidad },
        update: { cantidad: { increment: item.cantidad } }
      })
      await tx.stockSucursal.update({ where: { id: sourceStock.id }, data: { cantidad: { decrement: item.cantidad } } })
      for (const allocation of allocations) {
        const sourceLot = allocation.lotId ? knownLots.find(lot => lot.id === allocation.lotId)! : null
        if (sourceLot) {
          await tx.lote.update({ where: { id: sourceLot.id }, data: { cantidad: { decrement: allocation.quantity } } })
          await tx.lote.upsert({
            where: { codigo_medicamentoId_sucursalId: { codigo: sourceLot.codigo, medicamentoId: product.id, sucursalId: destination.id } },
            create: { codigo: sourceLot.codigo, medicamentoId: product.id, sucursalId: destination.id, cantidad: allocation.quantity, fechaVencimiento: sourceLot.fechaVencimiento, costoUnitario: sourceLot.costoUnitario },
            update: { cantidad: { increment: allocation.quantity } }
          })
        }
        await tx.detalleTransferencia.create({ data: { transferenciaId: record.id, medicamentoId: product.id, codigoLote: sourceLot?.codigo, fechaVencimiento: sourceLot?.fechaVencimiento, costoUnitario: sourceLot?.costoUnitario, cantidad: allocation.quantity } })
      }
      await tx.movimiento.create({ data: { id: `mov-${randomUUID()}`, medicamentoId: product.id, usuarioId: user.id, sucursalId: origin.id, tipo: 'salida', cantidad: item.cantidad, motivo: `Transferencia a ${destination.nombre}: ${input.motivo}`, fecha: new Date(), stockResultante: sourceStock.cantidad - item.cantidad } })
      await tx.movimiento.create({ data: { id: `mov-${randomUUID()}`, medicamentoId: product.id, usuarioId: user.id, sucursalId: destination.id, tipo: 'entrada', cantidad: item.cantidad, motivo: `Transferencia desde ${origin.nombre}: ${input.motivo}`, fecha: new Date(), stockResultante: destinationStock.cantidad } })
    }
    await tx.auditoria.create({ data: { usuarioId: user.id, accion: 'TRANSFERENCIA', entidad: 'Transferencia', entidadId: record.id, detalle: `${origin.nombre} → ${destination.nombre}; ${input.motivo}` } })
    return tx.transferencia.findUnique({ where: { id: record.id }, include: { origen: true, destino: true, items: { include: { medicamento: { select: { id: true, nombre: true } } } } } })
  })
  res.status(201).json(user.rol === 'ADMIN' || !transfer ? transfer : { ...transfer, items: transfer.items.map(({ costoUnitario: _cost, ...item }) => item) })
})
catalogoRouter.get('/sucursales/:id/inventario', requirePermission('inventory:read'), async (req, res) => {
  const user = res.locals.user as { id: string; rol: string; sucursalId?: string | null }
  const allowedBranch = await branchForUser(user, String(req.params.id))
  const rows = await prisma.stockSucursal.findMany({ where: { sucursalId: allowedBranch.id, medicamento: { archivadoEn: null } }, include: { medicamento: { include: { lotes: { where: { sucursalId: allowedBranch.id, cantidad: { gt: 0 } }, orderBy: [{ fechaVencimiento: 'asc' }, { createdAt: 'asc' }] } } }, sucursal: true }, orderBy: { medicamento: { nombre: 'asc' } } })
  res.json(rows.map(({ medicamento, sucursal, cantidad }) => ({
    ...calcularEstadosInventario({
      ...medicamento,
      stock: cantidad,
      fechaVencimiento: medicamento.lotes[0]?.fechaVencimiento ?? medicamento.fechaVencimiento,
      lotes: medicamento.lotes
    }),
    sucursal: sucursal.nombre,
    precioCompra: user.rol === 'ADMIN' ? medicamento.precioCompra : undefined,
    lotes: user.rol === 'ADMIN' ? medicamento.lotes : medicamento.lotes.map(({ costoUnitario: _cost, ...lot }) => lot)
  })))
})

catalogoRouter.get('/lotes', requirePermission('inventory:read'), async (req, res) => {
  const user = res.locals.user as { rol: string; sucursalId?: string | null }
  const selected = typeof req.query.sucursalId === 'string' ? req.query.sucursalId : undefined
  const sucursalId = (await branchForUser(user, selected)).id
  const lots = await prisma.lote.findMany({ where: { medicamento: { archivadoEn: null }, ...(sucursalId ? { sucursalId } : {}), ...(typeof req.query.medicamentoId === 'string' ? { medicamentoId: req.query.medicamentoId } : {}) }, include: { medicamento: { select: { id: true, nombre: true, codigoBarras: true } }, sucursal: { select: { id: true, nombre: true } } }, orderBy: [{ fechaVencimiento: 'asc' }, { createdAt: 'asc' }] })
  res.json(user.rol === 'ADMIN' ? lots : lots.map(({ costoUnitario: _cost, ...lot }) => lot))
})

const supplierSchema = z.object({ nombre: z.string().trim().min(2).max(160), email: z.string().email().max(254).optional().or(z.literal('')), telefono: z.string().max(40).optional(), notas: z.string().max(2000).optional() })
catalogoRouter.get('/proveedores', requirePermission('suppliers:manage'), async (req, res) => {
  const includeInactive = req.query.incluirInactivos === 'true'
  res.json(await prisma.proveedor.findMany({ where: includeInactive ? {} : { activo: true }, orderBy: { nombre: 'asc' } }))
})
catalogoRouter.post('/proveedores', requirePermission('suppliers:manage'), async (req, res) => {
  const supplier = await prisma.proveedor.create({ data: supplierSchema.parse(req.body) })
  await audit((res.locals.user as { id: string }).id, 'CREATE', 'Proveedor', supplier.id, supplier.nombre, req.ip)
  res.status(201).json(supplier)
})
catalogoRouter.patch('/proveedores/:id', requirePermission('suppliers:manage'), async (req, res) => {
  const data = supplierSchema.partial().extend({ activo: z.boolean().optional() }).parse(req.body)
  const supplier = await prisma.proveedor.update({ where: { id: String(req.params.id) }, data })
  await audit((res.locals.user as { id: string }).id, 'UPDATE', 'Proveedor', supplier.id, JSON.stringify(data), req.ip)
  res.json(supplier)
})

const receivingSchema = z.object({
  proveedorId: z.string().min(1), sucursalId: z.string().optional(),
  items: z.array(z.object({ medicamentoId: z.string().min(1), codigoLote: z.string().trim().min(1).max(100), cantidad: z.number().int().positive().max(2_000_000_000), fechaVencimiento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(validIsoDate), costoUnitario: z.number().positive().max(100_000_000).optional() })).min(1).max(500)
}).refine(input => input.items.every(item => item.fechaVencimiento >= new Date().toISOString().slice(0, 10)), { message: 'No se puede recibir un lote ya vencido', path: ['items'] })
catalogoRouter.post('/compras', requirePermission('inventory:receive'), async (req, res) => {
  const input = receivingSchema.parse(req.body)
  const user = res.locals.user as { id: string; rol: string; sucursalId?: string | null }
  const branchId = (await branchForUser(user, input.sucursalId)).id
  const purchase = await prisma.$transaction(async tx => {
    const supplier = await tx.proveedor.findUnique({ where: { id: input.proveedorId } })
    const branch = await tx.sucursal.findUnique({ where: { id: branchId } })
     if (!supplier?.activo || !branch?.activa) throw new AppError(400, 'Proveedor o sucursal inválidos')
    const purchaseRecord = await tx.compra.create({ data: { proveedorId: supplier.id, sucursalId: branch.id, usuarioId: user.id, total: 0 } })
    let total = 0
    for (const item of input.items) {
      const product = await tx.medicamento.findFirst({ where: { id: item.medicamentoId, archivadoEn: null } })
      if (!product) throw new AppError(404, `Medicamento inexistente: ${item.medicamentoId}`)
      const unitCost = user.rol === 'ADMIN' ? item.costoUnitario ?? product.precioCompra : product.precioCompra
      total += unitCost * item.cantidad
      const lot = await tx.lote.create({ data: { codigo: item.codigoLote, medicamentoId: product.id, sucursalId: branch.id, cantidad: item.cantidad, fechaVencimiento: item.fechaVencimiento, costoUnitario: unitCost } })
      const inventory = await tx.stockSucursal.upsert({ where: { medicamentoId_sucursalId: { medicamentoId: product.id, sucursalId: branch.id } }, create: { medicamentoId: product.id, sucursalId: branch.id, cantidad: item.cantidad }, update: { cantidad: { increment: item.cantidad } } })
      const averageCost = product.stock + item.cantidad > 0 ? (product.precioCompra * product.stock + unitCost * item.cantidad) / (product.stock + item.cantidad) : unitCost
      const updatedProduct = await tx.medicamento.update({ where: { id: product.id }, data: { stock: { increment: item.cantidad }, ...(user.rol === 'ADMIN' ? { precioCompra: Math.round(averageCost * 100) / 100 } : {}) } })
      await tx.detalleCompra.create({ data: { compraId: purchaseRecord.id, medicamentoId: product.id, loteId: lot.id, cantidad: item.cantidad, costoUnitario: unitCost } })
      await tx.movimiento.create({ data: { id: `mov-${randomUUID()}`, medicamentoId: product.id, sucursalId: branch.id, usuarioId: user.id, loteId: lot.id, tipo: 'entrada', cantidad: item.cantidad, motivo: `Recepción compra ${purchaseRecord.id}`, fecha: new Date(), stockResultante: updatedProduct.stock } })
      await tx.auditoria.create({ data: { usuarioId: user.id, accion: 'RECEPCION', entidad: 'Lote', entidadId: lot.id, detalle: `${product.nombre}; sucursal=${branch.nombre}; stock=${inventory.cantidad}` } })
    }
    await tx.compra.update({ where: { id: purchaseRecord.id }, data: { total: Math.round(total * 100) / 100 } })
    return tx.compra.findUnique({ where: { id: purchaseRecord.id }, include: { proveedor: true, sucursal: true, items: { include: { medicamento: true, lote: true } } } })
  })
  const safePurchase = user.rol !== 'ADMIN' && purchase ? { ...purchase, total: 0, items: purchase.items.map(item => ({ ...item, costoUnitario: 0, medicamento: { ...item.medicamento, precioCompra: 0 }, lote: { ...item.lote, costoUnitario: 0 } })) } : purchase
  res.status(201).json(safePurchase)
})
catalogoRouter.get('/compras', requirePermission('reports:inventory'), async (_req, res) => {
  const user = res.locals.user as { rol: string; sucursalId?: string | null }
  const branch = user.rol === 'ADMIN' ? null : await branchForUser(user)
  const purchases = await prisma.compra.findMany({ where: branch ? { sucursalId: branch.id } : {}, include: { proveedor: true, sucursal: true, items: { include: { medicamento: true, lote: true } } }, orderBy: { fecha: 'desc' }, take: 250 })
  res.json(user.rol === 'ADMIN' ? purchases : purchases.map(purchase => ({ ...purchase, total: 0, items: purchase.items.map(item => ({ ...item, costoUnitario: 0, medicamento: { ...item.medicamento, precioCompra: 0 }, lote: { ...item.lote, costoUnitario: 0 } })) })))
})

catalogoRouter.patch('/lotes/:id', requirePermission('lots:manage'), async (req, res) => {
  const input = z.object({ codigo: z.string().trim().min(1).max(100).optional(), cantidad: z.number().int().nonnegative().max(2_000_000_000).optional(), fechaVencimiento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(validIsoDate).optional(), costoUnitario: z.number().positive().max(100_000_000).optional() }).refine(v => Object.keys(v).length > 0).parse(req.body)
  const actor = res.locals.user as { id: string; rol: string; sucursalId?: string | null }
  if (actor.rol !== 'ADMIN' && 'costoUnitario' in input) { res.status(403).json({ error: 'Solo un administrador puede editar el costo' }); return }
  const lotId = String(req.params.id)
  const lotScope = await prisma.lote.findUnique({ where: { id: lotId } })
  if (!lotScope) { res.status(404).json({ error: 'Lote no encontrado' }); return }
  await branchForUser(actor, lotScope.sucursalId)
  const lot = await prisma.$transaction(async tx => {
    const current = await tx.lote.findUnique({ where: { id: lotId } })
     if (!current) throw new AppError(404, 'Lote no encontrado')
    if (input.cantidad !== undefined && input.cantidad < current.cantidad) {
      const stock = await tx.stockSucursal.findUnique({ where: { medicamentoId_sucursalId: { medicamentoId: current.medicamentoId, sucursalId: current.sucursalId } } })
       if (!stock || stock.cantidad < current.cantidad - input.cantidad) throw new AppError(422, 'El ajuste excede el stock disponible en esta sucursal')
    }
    const updated = await tx.lote.update({ where: { id: current.id }, data: input })
    if (input.cantidad !== undefined && input.cantidad !== current.cantidad) {
      const difference = input.cantidad - current.cantidad
      await tx.stockSucursal.update({ where: { medicamentoId_sucursalId: { medicamentoId: current.medicamentoId, sucursalId: current.sucursalId } }, data: { cantidad: { increment: difference } } })
      await tx.medicamento.update({ where: { id: current.medicamentoId }, data: { stock: { increment: difference } } })
      const medication = await tx.medicamento.findUniqueOrThrow({ where: { id: current.medicamentoId } })
       await tx.movimiento.create({ data: { id: `mov-${randomUUID()}`, medicamentoId: current.medicamentoId, sucursalId: current.sucursalId, usuarioId: (res.locals.user as { id: string }).id, loteId: current.id, tipo: difference > 0 ? 'entrada' : 'salida', cantidad: Math.abs(difference), motivo: 'Ajuste de lote con motivo de auditoría', fecha: new Date(), stockResultante: medication.stock } })
    }
    await tx.auditoria.create({ data: { usuarioId: actor.id, accion: 'UPDATE', entidad: 'Lote', entidadId: current.id, detalle: JSON.stringify(input) } })
    return updated
  })
  const user = actor
  res.json(user.rol === 'ADMIN' ? lot : { ...lot, costoUnitario: undefined })
})

catalogoRouter.get('/auditoria', requirePermission('audit:read'), async (req, res) => {
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100))
  const from = typeof req.query.from === 'string' ? new Date(req.query.from) : undefined
  const to = typeof req.query.to === 'string' ? new Date(req.query.to) : undefined
  if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime())) || (from && to && from > to)) { res.status(400).json({ error: 'Rango de fechas inválido' }); return }
  const entries = await prisma.auditoria.findMany({
    where: {
      ...(typeof req.query.entidad === 'string' ? { entidad: req.query.entidad } : {}),
      ...(typeof req.query.usuarioId === 'string' ? { usuarioId: req.query.usuarioId } : {}),
      ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {})
    }, orderBy: { createdAt: 'desc' }, take: limit
  })
  res.json(entries)
})

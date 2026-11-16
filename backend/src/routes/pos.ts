import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { audit } from '../auth/audit.js'
import { requirePermission } from '../middleware/auth.js'
import { ensureDefaultBranch } from '../branches/default.js'
import { calculateSale, enforceCashierDiscount, money, validatePayments, type PaymentMethod } from '../pos/rules.js'

export const posRouter = Router()
const methods = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA'] as const
const itemSchema = z.object({ medicamentoId: z.string().min(1), cantidad: z.number().int().positive() })
const paymentSchema = z.object({ metodo: z.enum(methods), monto: z.number().positive(), referencia: z.string().optional() })
const includeSale = { items: true, pagos: true, sucursal: true, usuario: { select: { id: true, nombre: true, email: true } } }
const moneyEnv = (key: string, fallback: number) => Number.isFinite(Number(process.env[key])) ? Number(process.env[key]) : fallback

posRouter.post('/ventas', requirePermission('sales:create'), async (req, res) => {
  const input = z.object({
    sucursalId: z.string().optional(), items: z.array(itemSchema).min(1), pagos: z.array(paymentSchema).min(1),
    descuentoPorcentaje: z.number().min(0).max(100).default(0), clienteNombre: z.string().trim().optional(), recetaRef: z.string().trim().optional()
  }).parse(req.body)
  const user = res.locals.user as { id: string; rol: string }
  const branch = input.sucursalId
    ? await prisma.sucursal.findUnique({ where: { id: input.sucursalId } })
    : await ensureDefaultBranch()
  if (!branch?.activa) { res.status(404).json({ error: 'Sucursal no encontrada o inactiva' }); return }
  const discountLimit = moneyEnv('CASHIER_MAX_DISCOUNT_PERCENT', 10)
  enforceCashierDiscount(user.rol, input.descuentoPorcentaje, discountLimit)

  const sale = await prisma.$transaction(async tx => {
    const cash = await tx.caja.findFirst({ where: { sucursalId: branch.id, usuarioId: user.id, estado: 'ABIERTA' } })
    if (!cash) throw Object.assign(new Error('Abre una caja antes de registrar ventas'), { status: 409 })
    let subtotal = 0
    const saleLines: { medicamentoId: string; loteId: string | null; nombre: string; cantidad: number; precioUnitario: number; costoUnitario: number; descuento: number; total: number }[] = []
    for (const item of input.items) {
      const product = await tx.medicamento.findUnique({ where: { id: item.medicamentoId } })
      if (!product) throw Object.assign(new Error(`Medicamento inexistente: ${item.medicamentoId}`), { status: 404 })
      if (product.requiereReceta && !input.recetaRef) throw Object.assign(new Error(`${product.nombre} requiere una referencia de receta`), { status: 422 })
      const inventory = await tx.stockSucursal.findUnique({ where: { medicamentoId_sucursalId: { medicamentoId: product.id, sucursalId: branch.id } } })
      if (!inventory || inventory.cantidad < item.cantidad) throw Object.assign(new Error(`Stock insuficiente para ${product.nombre}`), { status: 422 })
      const lots = await tx.lote.findMany({ where: { medicamentoId: product.id, sucursalId: branch.id, cantidad: { gt: 0 } }, orderBy: [{ fechaVencimiento: 'asc' }, { createdAt: 'asc' }] })
      const activeLots = lots.filter(lot => lot.fechaVencimiento >= new Date().toISOString().slice(0, 10))
      if (lots.length && activeLots.reduce((sum, lot) => sum + lot.cantidad, 0) < item.cantidad) throw Object.assign(new Error(`No hay suficientes unidades vigentes de ${product.nombre}`), { status: 422 })
      let remaining = item.cantidad
      const allocations: { lotId: string | null; quantity: number }[] = []
      if (lots.length) {
        for (const lot of activeLots) {
          if (!remaining) break
          const quantity = Math.min(remaining, lot.cantidad)
          await tx.lote.update({ where: { id: lot.id }, data: { cantidad: { decrement: quantity } } })
          allocations.push({ lotId: lot.id, quantity })
          remaining -= quantity
        }
      } else allocations.push({ lotId: null, quantity: item.cantidad })
      const lineAmount = money(item.cantidad * product.precioVenta)
      subtotal += lineAmount
      for (const allocation of allocations) {
        const cost = allocation.lotId ? lots.find(lot => lot.id === allocation.lotId)?.costoUnitario ?? product.precioCompra : product.precioCompra
        const lineTotal = money(allocation.quantity * product.precioVenta)
        saleLines.push({ medicamentoId: product.id, loteId: allocation.lotId, nombre: product.nombre, cantidad: allocation.quantity, precioUnitario: product.precioVenta, costoUnitario: cost, descuento: money(lineTotal * input.descuentoPorcentaje / 100), total: money(lineTotal * (1 - input.descuentoPorcentaje / 100)) })
      }
      await tx.stockSucursal.update({ where: { id: inventory.id }, data: { cantidad: { decrement: item.cantidad } } })
      await tx.medicamento.update({ where: { id: product.id }, data: { stock: { decrement: item.cantidad } } })
      await tx.movimiento.create({ data: { id: `mov-${randomUUID()}`, medicamentoId: product.id, sucursalId: branch.id, usuarioId: user.id, tipo: 'salida', cantidad: item.cantidad, motivo: 'Venta POS', fecha: new Date().toISOString(), stockResultante: product.stock - item.cantidad } })
    }
    const summary = calculateSale(subtotal, input.descuentoPorcentaje, moneyEnv('TAX_RATE_PERCENT', 0))
    validatePayments(summary.total, input.pagos)
    const saleId = `venta-${randomUUID()}`
    const created = await tx.venta.create({ data: {
      id: saleId, numero: `V-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`, sucursalId: branch.id, usuarioId: user.id,
      clienteNombre: input.clienteNombre || null, recetaRef: input.recetaRef || null, ...summary,
      moneda: process.env.CURRENCY || 'USD', items: { create: saleLines }, pagos: { create: input.pagos }
    }, include: includeSale })
    const cashReceived = money(input.pagos.filter(payment => payment.metodo === 'EFECTIVO').reduce((sum, payment) => sum + payment.monto, 0))
    if (cashReceived) await tx.movimientoCaja.create({ data: { cajaId: cash.id, ventaId: saleId, tipo: 'ENTRADA', monto: cashReceived, motivo: `Cobro venta ${created.numero}` } })
    await tx.auditoria.create({ data: { usuarioId: user.id, accion: 'VENTA', entidad: 'Venta', entidadId: saleId, detalle: JSON.stringify({ total: summary.total, items: input.items.length }) } })
    return created
  })
  res.status(201).json(sale)
})

posRouter.get('/config', async (_req, res) => res.json({
  moneda: process.env.CURRENCY || 'USD',
  impuestoPorcentaje: moneyEnv('TAX_RATE_PERCENT', 0),
  descuentoMaximoCajero: moneyEnv('CASHIER_MAX_DISCOUNT_PERCENT', 10)
}))

posRouter.get('/ventas', requirePermission('sales:read-own'), async (req, res) => {
  const user = res.locals.user as { id: string; rol: string }
  const from = typeof req.query.from === 'string' ? new Date(req.query.from) : undefined
  const to = typeof req.query.to === 'string' ? new Date(req.query.to) : undefined
  const sales = await prisma.venta.findMany({ where: {
    ...(user.rol === 'ADMIN' ? {} : { usuarioId: user.id }),
    ...(from || to ? { fecha: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {})
  }, include: { items: true, pagos: true, sucursal: true }, orderBy: { fecha: 'desc' }, take: 200 })
  res.json(sales)
})

posRouter.get('/ventas/:id', requirePermission('sales:read-own'), async (req, res) => {
  const user = res.locals.user as { id: string; rol: string }
  const sale = await prisma.venta.findUnique({ where: { id: req.params.id }, include: includeSale })
  if (!sale || (user.rol !== 'ADMIN' && sale.usuarioId !== user.id)) { res.status(404).json({ error: 'Venta no encontrada' }); return }
  res.json(sale)
})

posRouter.post('/caja/abrir', requirePermission('cash:manage-own'), async (req, res) => {
  const input = z.object({ sucursalId: z.string().optional(), montoInicial: z.number().nonnegative() }).parse(req.body)
  const user = res.locals.user as { id: string }
  const branch = input.sucursalId ? await prisma.sucursal.findUnique({ where: { id: input.sucursalId } }) : await ensureDefaultBranch()
  if (!branch?.activa) { res.status(404).json({ error: 'Sucursal no encontrada' }); return }
  const existing = await prisma.caja.findFirst({ where: { sucursalId: branch.id, usuarioId: user.id, estado: 'ABIERTA' } })
  if (existing) { res.status(409).json({ error: 'Ya tienes una caja abierta en esta sucursal' }); return }
  const cash = await prisma.caja.create({ data: { sucursalId: branch.id, usuarioId: user.id, apertura: input.montoInicial } })
  await audit(user.id, 'APERTURA', 'Caja', cash.id, String(input.montoInicial), req.ip)
  res.status(201).json(cash)
})

posRouter.get('/caja/actual', requirePermission('cash:manage-own'), async (req, res) => {
  const user = res.locals.user as { id: string }
  const cash = await prisma.caja.findFirst({ where: { usuarioId: user.id, estado: 'ABIERTA' }, include: { movimientos: true, sucursal: true }, orderBy: { abiertaEn: 'desc' } })
  if (!cash) { res.json(null); return }
  const expected = money(cash.apertura + cash.movimientos.reduce((sum, movement) => sum + (movement.tipo === 'ENTRADA' ? movement.monto : -movement.monto), 0))
  res.json({ ...cash, cierreEsperado: expected })
})

posRouter.post('/caja/movimientos', requirePermission('cash:manage-own'), async (req, res) => {
  const input = z.object({ tipo: z.enum(['ENTRADA', 'SALIDA']), monto: z.number().positive(), motivo: z.string().trim().min(3) }).parse(req.body)
  const user = res.locals.user as { id: string }
  const cash = await prisma.caja.findFirst({ where: { usuarioId: user.id, estado: 'ABIERTA' } })
  if (!cash) { res.status(409).json({ error: 'No hay una caja abierta' }); return }
  const movement = await prisma.movimientoCaja.create({ data: { cajaId: cash.id, ...input } })
  await audit(user.id, input.tipo, 'Caja', cash.id, `${input.monto} ${input.motivo}`, req.ip)
  res.status(201).json(movement)
})

posRouter.post('/caja/cerrar', requirePermission('cash:manage-own'), async (req, res) => {
  const input = z.object({ montoDeclarado: z.number().nonnegative() }).parse(req.body)
  const user = res.locals.user as { id: string }
  const cash = await prisma.caja.findFirst({ where: { usuarioId: user.id, estado: 'ABIERTA' }, include: { movimientos: true } })
  if (!cash) { res.status(409).json({ error: 'No hay una caja abierta' }); return }
  const expected = money(cash.apertura + cash.movimientos.reduce((sum, movement) => sum + (movement.tipo === 'ENTRADA' ? movement.monto : -movement.monto), 0))
  const closed = await prisma.caja.update({ where: { id: cash.id }, data: { estado: 'CERRADA', cierreDeclarado: input.montoDeclarado, cierreEsperado: expected, cerradaEn: new Date() } })
  await audit(user.id, 'CIERRE', 'Caja', cash.id, JSON.stringify({ declarado: input.montoDeclarado, esperado: expected, diferencia: money(input.montoDeclarado - expected) }), req.ip)
  res.json({ ...closed, diferencia: money(input.montoDeclarado - expected) })
})

posRouter.post('/ventas/:id/devoluciones', requirePermission('sales:return-own'), async (req, res) => {
  const user = res.locals.user as { id: string; rol: string }
  const input = z.object({ motivo: z.string().trim().min(3), metodoReembolso: z.enum(methods), items: z.array(z.object({ detalleVentaId: z.string().min(1), cantidad: z.number().int().positive() })).min(1) }).parse(req.body)
  const sale = await prisma.venta.findUnique({ where: { id: req.params.id }, include: { items: true, devoluciones: { include: { items: true } } } })
  if (!sale || (user.rol !== 'ADMIN' && sale.usuarioId !== user.id)) { res.status(404).json({ error: 'Venta no encontrada' }); return }
  if (sale.estado !== 'COMPLETADA') { res.status(409).json({ error: 'La venta no admite devoluciones' }); return }
  const returned = await prisma.$transaction(async tx => {
    let total = 0
    const lines: { detalleVentaId: string; loteId: string | null; cantidad: number; total: number }[] = []
    for (const item of input.items) {
      const soldItem = sale.items.find(line => line.id === item.detalleVentaId)
      if (!soldItem) throw Object.assign(new Error('El artículo no pertenece a esta venta'), { status: 400 })
      const previous = sale.devoluciones.flatMap(d => d.items).filter(line => line.detalleVentaId === item.detalleVentaId).reduce((sum, line) => sum + line.cantidad, 0)
      if (previous + item.cantidad > soldItem.cantidad) throw Object.assign(new Error('La cantidad supera las unidades vendidas disponibles para devolución'), { status: 422 })
      const amount = money(soldItem.precioUnitario * item.cantidad * (1 - sale.descuento / (sale.subtotal || 1)))
      total += amount
      lines.push({ detalleVentaId: soldItem.id, loteId: soldItem.loteId, cantidad: item.cantidad, total: amount })
      const inventory = await tx.stockSucursal.findUnique({ where: { medicamentoId_sucursalId: { medicamentoId: soldItem.medicamentoId, sucursalId: sale.sucursalId } } })
      if (inventory) await tx.stockSucursal.update({ where: { id: inventory.id }, data: { cantidad: { increment: item.cantidad } } })
      const updatedProduct = await tx.medicamento.update({ where: { id: soldItem.medicamentoId }, data: { stock: { increment: item.cantidad } } })
      if (soldItem.loteId) await tx.lote.update({ where: { id: soldItem.loteId }, data: { cantidad: { increment: item.cantidad } } })
      await tx.movimiento.create({ data: { id: `mov-${randomUUID()}`, medicamentoId: soldItem.medicamentoId, sucursalId: sale.sucursalId, usuarioId: user.id, loteId: soldItem.loteId, tipo: 'entrada', cantidad: item.cantidad, motivo: `Devolución ${sale.id}`, fecha: new Date().toISOString(), stockResultante: updatedProduct.stock } })
    }
    const amount = money(total)
    const refund = await tx.devolucion.create({ data: { ventaId: sale.id, usuarioId: user.id, motivo: input.motivo, metodoReembolso: input.metodoReembolso, total: amount, items: { create: lines } } })
    if (input.metodoReembolso === 'EFECTIVO') {
      const cash = await tx.caja.findFirst({ where: { usuarioId: user.id, sucursalId: sale.sucursalId, estado: 'ABIERTA' } })
      if (!cash) throw Object.assign(new Error('Se requiere caja abierta para reembolsar efectivo'), { status: 409 })
      await tx.movimientoCaja.create({ data: { cajaId: cash.id, tipo: 'SALIDA', monto: amount, motivo: `Reembolso venta ${sale.numero}` } })
    }
    const totalReturned = sale.devoluciones.reduce((sum, d) => sum + d.total, 0) + amount
    if (totalReturned >= sale.total) await tx.venta.update({ where: { id: sale.id }, data: { estado: 'DEVUELTA' } })
    await tx.auditoria.create({ data: { usuarioId: user.id, accion: 'DEVOLUCION', entidad: 'Venta', entidadId: sale.id, detalle: `${amount} ${input.motivo}` } })
    return refund
  })
  res.status(201).json(returned)
})

posRouter.post('/ventas/:id/anular', requirePermission('sales:void-own'), async (req, res) => {
  const user = res.locals.user as { id: string; rol: string }
  const sale = await prisma.venta.findUnique({ where: { id: req.params.id }, include: { items: true, pagos: true } })
  if (!sale || (user.rol !== 'ADMIN' && sale.usuarioId !== user.id)) { res.status(404).json({ error: 'Venta no encontrada' }); return }
  if (sale.estado !== 'COMPLETADA') { res.status(409).json({ error: 'La venta ya fue anulada o devuelta' }); return }
  if (user.rol !== 'ADMIN') {
    const saleCashEntry = await prisma.movimientoCaja.findUnique({ where: { ventaId: sale.id }, include: { caja: true } })
    if (saleCashEntry?.caja.estado === 'CERRADA') { res.status(409).json({ error: 'No se pueden anular ventas de una caja cerrada' }); return }
  }
  const result = await prisma.$transaction(async tx => {
    for (const line of sale.items) {
      await tx.stockSucursal.update({ where: { medicamentoId_sucursalId: { medicamentoId: line.medicamentoId, sucursalId: sale.sucursalId } }, data: { cantidad: { increment: line.cantidad } } })
      const updatedProduct = await tx.medicamento.update({ where: { id: line.medicamentoId }, data: { stock: { increment: line.cantidad } } })
      if (line.loteId) await tx.lote.update({ where: { id: line.loteId }, data: { cantidad: { increment: line.cantidad } } })
      await tx.movimiento.create({ data: { id: `mov-${randomUUID()}`, medicamentoId: line.medicamentoId, sucursalId: sale.sucursalId, usuarioId: user.id, loteId: line.loteId, tipo: 'entrada', cantidad: line.cantidad, motivo: `Anulación venta ${sale.numero}`, fecha: new Date().toISOString(), stockResultante: updatedProduct.stock } })
    }
    const cashRefund = money(sale.pagos.filter(payment => payment.metodo === 'EFECTIVO').reduce((sum, payment) => sum + payment.monto, 0))
    const cash = await tx.caja.findFirst({ where: { usuarioId: user.id, sucursalId: sale.sucursalId, estado: 'ABIERTA' } })
    if (cash && cashRefund) await tx.movimientoCaja.create({ data: { cajaId: cash.id, tipo: 'SALIDA', monto: cashRefund, motivo: `Anulación venta ${sale.numero}` } })
    const canceled = await tx.venta.update({ where: { id: sale.id }, data: { estado: 'ANULADA' }, include: includeSale })
    await tx.auditoria.create({ data: { usuarioId: user.id, accion: 'ANULACION', entidad: 'Venta', entidadId: sale.id } })
    return canceled
  })
  res.json(result)
})

export type { PaymentMethod }

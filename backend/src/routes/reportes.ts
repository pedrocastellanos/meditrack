import { Router } from 'express'
import { prisma } from '../lib/prisma.js'
import { requirePermission } from '../middleware/auth.js'

export const reportesRouter = Router()
reportesRouter.get('/ventas', requirePermission('reports:all'), async (req, res) => {
  const from = typeof req.query.from === 'string' ? new Date(req.query.from) : new Date(Date.now() - 30 * 86_400_000)
  const to = typeof req.query.to === 'string' ? new Date(req.query.to) : new Date()
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) { res.status(400).json({ error: 'Rango de fechas inválido' }); return }
  const branchId = typeof req.query.sucursalId === 'string' ? req.query.sucursalId : undefined
  const sales = await prisma.venta.findMany({ where: { fecha: { gte: from, lte: to }, ...(branchId ? { sucursalId: branchId } : {}) }, include: { items: true, pagos: true, sucursal: true, usuario: { select: { nombre: true } } }, orderBy: { fecha: 'desc' } })
  const completed = sales.filter(sale => sale.estado === 'COMPLETADA' || sale.estado === 'DEVUELTA')
  const totalVentas = completed.reduce((sum, sale) => sum + sale.total - sale.devoluciones.reduce((n, refund) => n + refund.total, 0), 0)
  const totalCosto = completed.reduce((sum, sale) => sum + sale.items.reduce((n, line) => n + line.costoUnitario * line.cantidad, 0), 0)
  const byProduct = new Map<string, { medicamentoId: string; nombre: string; unidades: number; ingresos: number }>()
  for (const sale of completed) for (const line of sale.items) {
    const current = byProduct.get(line.medicamentoId) ?? { medicamentoId: line.medicamentoId, nombre: line.nombre, unidades: 0, ingresos: 0 }
    current.unidades += line.cantidad; current.ingresos += line.total; byProduct.set(line.medicamentoId, current)
  }
  res.json({
    desde: from, hasta: to, numeroVentas: completed.length, ingresos: Math.round(totalVentas * 100) / 100,
    costo: Math.round(totalCosto * 100) / 100, margen: Math.round((totalVentas - totalCosto) * 100) / 100,
    porProducto: [...byProduct.values()].sort((a, b) => b.unidades - a.unidades), ventas: sales
  })
})

reportesRouter.get('/inventario', requirePermission('reports:inventory'), async (_req, res) => {
  const products = await prisma.medicamento.findMany({ include: { inventarioSucursales: { include: { sucursal: true } }, lotes: true } })
  res.json(products.map(product => ({
    id: product.id, nombre: product.nombre, categoria: product.categoria, stock: product.stock,
    stockMinimo: product.stockMinimo, precioCompra: product.precioCompra, precioVenta: product.precioVenta,
    valorExistencias: product.precioCompra * product.stock,
    sucursales: product.inventarioSucursales.map(stock => ({ sucursal: stock.sucursal.nombre, cantidad: stock.cantidad })),
    lotes: product.lotes.length, vencimientos: product.lotes.filter(lot => lot.cantidad > 0).map(lot => ({ codigo: lot.codigo, cantidad: lot.cantidad, fechaVencimiento: lot.fechaVencimiento }))
  })))
})

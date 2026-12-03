import { Router } from 'express'
import { prisma } from '../lib/prisma.js'
import { requirePermission } from '../middleware/auth.js'
import { branchForUser } from '../branches/default.js'

export const dashboardRouter = Router()
const daysUntil = (date: string) => Math.floor((new Date(`${date}T00:00:00`).getTime() - new Date(new Date().toDateString()).getTime()) / 86_400_000)
const stockStatus = (stock: number, minimum: number) => stock <= 0 ? 'agotado' : stock < minimum ? 'bajo' : 'normal'
const hasExpiredLot = (medicine: { fechaVencimiento: string; lotes?: { cantidad: number; fechaVencimiento: string }[] }) => medicine.lotes?.length ? medicine.lotes.some(lot => lot.cantidad > 0 && daysUntil(lot.fechaVencimiento) < 0) : daysUntil(medicine.fechaVencimiento) < 0
const hasSoonLot = (medicine: { fechaVencimiento: string; lotes?: { cantidad: number; fechaVencimiento: string }[] }) => medicine.lotes?.length ? medicine.lotes.some(lot => lot.cantidad > 0 && daysUntil(lot.fechaVencimiento) >= 0 && daysUntil(lot.fechaVencimiento) <= 30) : daysUntil(medicine.fechaVencimiento) >= 0 && daysUntil(medicine.fechaVencimiento) <= 30

dashboardRouter.get('/alertas', async (_req, res) => {
  const user = res.locals.user as { rol: string; sucursalId?: string | null }
  const branch = user.rol !== 'ADMIN' ? await branchForUser(user) : null
  let meds = await prisma.medicamento.findMany({ include: { historialMovimientos: false, lotes: { where: branch ? { sucursalId: branch.id } : undefined, orderBy: [{ fechaVencimiento: 'asc' }, { createdAt: 'asc' }] } } })
  if (branch) {
    const stocks = await prisma.stockSucursal.findMany({ where: { sucursalId: branch.id }, select: { medicamentoId: true, cantidad: true } })
    const quantity = new Map(stocks.map(stock => [stock.medicamentoId, stock.cantidad]))
    meds = meds.map(med => ({ ...med, stock: quantity.get(med.id) ?? 0 }))
  }
  const safe = (list: typeof meds) => list.map(medicine => {
    const dated = { ...medicine, fechaVencimiento: medicine.lotes.find(lot => lot.cantidad > 0)?.fechaVencimiento ?? medicine.fechaVencimiento }
    if (user.rol === 'ADMIN') return dated
    const { precioCompra: _cost, lotes, ...med } = dated
    return { ...med, lotes: lotes.map(({ costoUnitario: _lotCost, ...lot }) => lot) }
  })
  res.json({
    stockBajo: safe(meds.filter(m => stockStatus(m.stock, m.stockMinimo) === 'bajo')),
    agotados: safe(meds.filter(m => stockStatus(m.stock, m.stockMinimo) === 'agotado')),
    vencidos: safe(meds.filter(hasExpiredLot)),
    proximosVencer: safe(meds.filter(hasSoonLot))
  })
})

dashboardRouter.get('/dashboard', requirePermission('reports:all'), async (_req, res) => {
  const user = res.locals.user as { rol: string; sucursalId?: string | null }
  const branch = user.rol !== 'ADMIN' ? await branchForUser(user) : null
  let meds = await prisma.medicamento.findMany({ include: { lotes: { where: branch ? { sucursalId: branch.id } : undefined, orderBy: [{ fechaVencimiento: 'asc' }, { createdAt: 'asc' }] } } })
  if (branch) {
    const stocks = await prisma.stockSucursal.findMany({ where: { sucursalId: branch.id }, select: { medicamentoId: true, cantidad: true } })
    const quantity = new Map(stocks.map(stock => [stock.medicamentoId, stock.cantidad]))
    meds = meds.map(med => ({ ...med, stock: quantity.get(med.id) ?? 0 }))
  }
  const stockBajo = meds.filter(m => stockStatus(m.stock, m.stockMinimo) === 'bajo')
  const agotados = meds.filter(m => stockStatus(m.stock, m.stockMinimo) === 'agotado')
  const vencidos = meds.filter(hasExpiredLot)
  const proximosVencer = meds.filter(hasSoonLot)
  const countByCategory = new Map<string, number>()
  const valueByCategory = new Map<string, number>()
  for (const m of meds) {
    countByCategory.set(m.categoria, (countByCategory.get(m.categoria) ?? 0) + 1)
    valueByCategory.set(m.categoria, (valueByCategory.get(m.categoria) ?? 0) + m.precioVenta * m.stock)
  }
  const margins = meds.map(m => ({ nombre: m.nombre, margen: m.precioVenta - m.precioCompra, margenPorcentaje: m.precioCompra ? (m.precioVenta - m.precioCompra) / m.precioCompra * 100 : 0 }))
  const byMargin = [...margins].sort((a, b) => a.margenPorcentaje - b.margenPorcentaje)
  const sortedCount = [...countByCategory].sort((a, b) => b[1] - a[1])
  const sortedValue = [...valueByCategory].sort((a, b) => b[1] - a[1])
  res.json({
    totalMedicamentos: meds.length, totalUnidades: meds.reduce((s, m) => s + m.stock, 0),
    valorCompra: meds.reduce((s, m) => s + m.precioCompra * m.stock, 0),
    valorVenta: meds.reduce((s, m) => s + m.precioVenta * m.stock, 0),
    stockBajo: stockBajo.length, agotados: agotados.length, vencidos: vencidos.length, proximosVencer: proximosVencer.length,
    conteoCategorias: sortedCount, categoriaMasPoblada: sortedCount[0]?.[0] ?? 'N/A', categoriaMayorValor: sortedValue[0]?.[0] ?? 'N/A',
    porcentajeReceta: meds.length ? Math.round(meds.filter(m => m.requiereReceta).length / meds.length * 100) : 0,
    margenPromedio: margins.length ? margins.reduce((s, m) => s + m.margenPorcentaje, 0) / margins.length : 0,
    mayorMargen: byMargin.at(-1) ?? { nombre: 'N/A', margen: 0, margenPorcentaje: 0 },
    menorMargen: byMargin[0] ?? { nombre: 'N/A', margen: 0, margenPorcentaje: 0 },
    inventarioRiesgo: meds.filter(medicine => hasExpiredLot(medicine) || hasSoonLot(medicine)).reduce((sum, medicine) => {
      const activeRiskLots = medicine.lotes.filter(lot => lot.cantidad > 0 && (daysUntil(lot.fechaVencimiento) < 0 || daysUntil(lot.fechaVencimiento) <= 30))
      return sum + (activeRiskLots.length ? activeRiskLots.reduce((lotTotal, lot) => lotTotal + lot.cantidad * lot.costoUnitario, 0) : medicine.precioCompra * medicine.stock)
    }, 0)
  })
})

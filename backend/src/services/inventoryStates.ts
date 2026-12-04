import { diasHastaFecha } from '@meditrack/shared'
import { Prisma } from '@prisma/client'

export type EstadoStock = 'normal' | 'bajo' | 'agotado'
export type EstadoVencimiento = 'vigente' | 'próximo a vencer' | 'vencido'

export const stockBajoSql = (stock: Prisma.Sql, minimum: Prisma.Sql) =>
  Prisma.sql`${stock} > 0 AND ${stock} < ${minimum}`

export const stockAgotadoSql = (stock: Prisma.Sql) => Prisma.sql`${stock} <= 0`

const lotBranchScope = (branchId?: string) =>
  branchId ? Prisma.sql`AND l."sucursalId" = ${branchId}` : Prisma.empty

export function rangoVencimientos(now = new Date()) {
  const today = isoLocalDate(now)
  const limit = new Date(now)
  limit.setDate(limit.getDate() + 30)
  return { today, soon: isoLocalDate(limit) }
}

function isoLocalDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function vencidoSql(medicineId: Prisma.Sql, baseDate: Prisma.Sql, branchId: string | undefined, today: string) {
  const scope = lotBranchScope(branchId)
  return Prisma.sql`CASE
    WHEN EXISTS (SELECT 1 FROM "Lote" l WHERE l."medicamentoId" = ${medicineId} ${scope} AND l."cantidad" > 0)
      THEN EXISTS (SELECT 1 FROM "Lote" l WHERE l."medicamentoId" = ${medicineId} ${scope} AND l."cantidad" > 0 AND l."fechaVencimiento" < ${today})
    ELSE ${baseDate} < ${today}
  END`
}

export function proximoAVencerSql(medicineId: Prisma.Sql, baseDate: Prisma.Sql, branchId: string | undefined, today: string, limit: string) {
  const scope = lotBranchScope(branchId)
  const expiredLotScope = branchId ? Prisma.sql`AND expiredLot."sucursalId" = ${branchId}` : Prisma.empty
  return Prisma.sql`CASE
    WHEN EXISTS (SELECT 1 FROM "Lote" l WHERE l."medicamentoId" = ${medicineId} ${scope} AND l."cantidad" > 0)
      THEN EXISTS (SELECT 1 FROM "Lote" l WHERE l."medicamentoId" = ${medicineId} ${scope} AND l."cantidad" > 0 AND l."fechaVencimiento" >= ${today} AND l."fechaVencimiento" <= ${limit})
        AND NOT EXISTS (SELECT 1 FROM "Lote" expiredLot WHERE expiredLot."medicamentoId" = ${medicineId} ${expiredLotScope} AND expiredLot."cantidad" > 0 AND expiredLot."fechaVencimiento" < ${today})
    ELSE ${baseDate} >= ${today} AND ${baseDate} <= ${limit}
  END`
}

export function calcularEstadoStock(stock: number, stockMinimo: number): EstadoStock {
  if (stock <= 0) return 'agotado'
  return stock < stockMinimo ? 'bajo' : 'normal'
}

export function calcularEstadoVencimiento(fechaVencimiento: string): EstadoVencimiento {
  return calcularEstadoPorLotes(fechaVencimiento, []).estadoVencimiento
}

export function calcularEstadoPorLotes(
  fechaVencimiento: string,
  lotes: { cantidad: number; fechaVencimiento: string }[]
): { estadoVencimiento: EstadoVencimiento; diasParaVencer: number } {
  const lotesConStock = lotes.filter(lote => lote.cantidad > 0)
  const fechas = lotesConStock.length ? lotesConStock.map(lote => lote.fechaVencimiento) : [fechaVencimiento]
  const dias = fechas.map(fecha => diasHastaFecha(fecha))
  const minDias = Math.min(...dias)
  if (dias.some(value => value < 0)) return { estadoVencimiento: 'vencido', diasParaVencer: minDias }
  if (dias.some(value => value <= 30)) return { estadoVencimiento: 'próximo a vencer', diasParaVencer: minDias }
  return { estadoVencimiento: 'vigente', diasParaVencer: minDias }
}

export function calcularEstadosInventario<T extends {
  stock: number
  stockMinimo: number
  fechaVencimiento: string
  lotes?: { cantidad: number; fechaVencimiento: string }[]
}>(medicamento: T) {
  const vencimiento = calcularEstadoPorLotes(medicamento.fechaVencimiento, medicamento.lotes ?? [])
  return {
    ...medicamento,
    estadoStock: calcularEstadoStock(medicamento.stock, medicamento.stockMinimo),
    ...vencimiento
  }
}

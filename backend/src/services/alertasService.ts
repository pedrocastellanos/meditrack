import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import {
  calcularEstadosInventario,
  proximoAVencerSql,
  rangoVencimientos,
  stockAgotadoSql,
  stockBajoSql,
  vencidoSql
} from './inventoryStates.js'

export async function obtenerAlertasInventario(branchId?: string, includeCosts = false) {
  const { today, soon } = rangoVencimientos()
  const stockJoin = branchId
    ? Prisma.sql`LEFT JOIN "StockSucursal" s ON s."medicamentoId" = m."id" AND s."sucursalId" = ${branchId}`
    : Prisma.empty
  const stock = branchId
    ? Prisma.sql`COALESCE(s."cantidad", 0)`
    : Prisma.sql`m."stock"`
  const id = Prisma.sql`inventario."id"`
  const expiryDate = Prisma.sql`inventario."fechaVencimiento"`
  const lowStock = stockBajoSql(Prisma.sql`inventario."stock"`, Prisma.sql`inventario."stockMinimo"`)
  const outOfStock = stockAgotadoSql(Prisma.sql`inventario."stock"`)
  const expired = vencidoSql(id, expiryDate, branchId, today)
  const expiringSoon = proximoAVencerSql(id, expiryDate, branchId, today, soon)

  const candidateRows = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    WITH inventario AS (
      SELECT m."id", m."stockMinimo", m."fechaVencimiento", ${stock} AS "stock"
      FROM "Medicamento" m ${stockJoin}
      WHERE m."archivadoEn" IS NULL
    )
    SELECT inventario."id"
    FROM inventario
    WHERE ${lowStock} OR ${outOfStock} OR ${expired} OR ${expiringSoon}
  `)
  const ids = candidateRows.map(row => row.id)
  if (ids.length === 0) {
    return { stockBajo: [], agotados: [], vencidos: [], proximosVencer: [] }
  }

  const medicines = await prisma.medicamento.findMany({
    where: { id: { in: ids } },
    include: {
      inventarioSucursales: {
        where: branchId ? { sucursalId: branchId } : { sucursalId: '__no_branch__' },
        select: { cantidad: true }
      },
      lotes: {
        where: { ...(branchId ? { sucursalId: branchId } : {}), cantidad: { gt: 0 } },
        select: { cantidad: true, fechaVencimiento: true, costoUnitario: true },
        orderBy: [{ fechaVencimiento: 'asc' }, { createdAt: 'asc' }]
      }
    }
  })

  const annotated = medicines.map(medicine => {
    const stock = branchId ? medicine.inventarioSucursales[0]?.cantidad ?? 0 : medicine.stock
    return calcularEstadosInventario({
      ...medicine,
      stock,
      fechaVencimiento: medicine.lotes[0]?.fechaVencimiento ?? medicine.fechaVencimiento,
      lotes: medicine.lotes
    })
  })
  const safe = (list: typeof annotated) => list.map(({ inventarioSucursales: _stocks, lotes, ...medicine }) => {
    if (includeCosts) return { ...medicine, lotes }
    const { precioCompra: _cost, ...publicMedicine } = medicine
    return { ...publicMedicine, lotes: lotes.map(({ costoUnitario: _lotCost, ...lot }) => lot) }
  })
  const stockBajo = annotated.filter(medicine => medicine.estadoStock === 'bajo')
  const agotados = annotated.filter(medicine => medicine.estadoStock === 'agotado')
  const vencidos = annotated.filter(medicine => medicine.estadoVencimiento === 'vencido')
  const proximosVencer = annotated.filter(medicine => medicine.estadoVencimiento === 'próximo a vencer')

  return {
    stockBajo: safe(stockBajo),
    agotados: safe(agotados),
    vencidos: safe(vencidos),
    proximosVencer: safe(proximosVencer)
  }
}

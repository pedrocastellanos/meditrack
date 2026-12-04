import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { proximoAVencerSql, rangoVencimientos, stockAgotadoSql, stockBajoSql, vencidoSql } from './inventoryStates.js'

interface SummaryRow {
  totalMedicamentos: number | bigint
  totalUnidades: number | bigint
  valorCompra: number
  valorVenta: number
  stockBajo: number | bigint
  agotados: number | bigint
  productosConReceta: number | bigint
  margenPromedio: number | null
  inventarioRiesgo: number
  vencidos: number | bigint
  proximosVencer: number | bigint
}

interface CategoryRow {
  categoria: string
  cantidad: number | bigint
  valor: number
}

interface MarginRow {
  nombre: string
  margen: number
  margenPorcentaje: number
}

export async function obtenerMetricasDashboard(branchId?: string) {
  const { today, soon } = rangoVencimientos()

  const stockJoin = branchId
    ? Prisma.sql`LEFT JOIN "StockSucursal" s ON s."medicamentoId" = m."id" AND s."sucursalId" = ${branchId}`
    : Prisma.empty
  const stockValue = branchId ? Prisma.sql`COALESCE(s."cantidad", 0)` : Prisma.sql`m."stock"`
  const lotScope = branchId ? Prisma.sql`AND l."sucursalId" = ${branchId}` : Prisma.empty
  const riskLotsScope = branchId ? Prisma.sql`AND lr."sucursalId" = ${branchId}` : Prisma.empty
  const medicineId = Prisma.sql`inventario."id"`
  const baseExpiration = Prisma.sql`"fechaVencimiento"`
  const expired = vencidoSql(medicineId, baseExpiration, branchId, today)
  const expiringSoon = proximoAVencerSql(medicineId, baseExpiration, branchId, today, soon)
  const stockBelowMinimum = stockBajoSql(Prisma.sql`"stock"`, Prisma.sql`"stockMinimo"`)
  const outOfStock = stockAgotadoSql(Prisma.sql`"stock"`)

  const inventory = Prisma.sql`
    WITH inventario AS (
      SELECT m."id", m."nombre", m."categoria",
        m."precioCompraCents" AS "precioCompra", m."precioVentaCents" AS "precioVenta",
        m."stockMinimo", m."fechaVencimiento", m."requiereReceta", ${stockValue} AS "stock"
      FROM "Medicamento" m ${stockJoin}
      WHERE m."archivadoEn" IS NULL
    )
  `

  const [summaryRows, categories, highestRows, lowestRows] = await Promise.all([
    prisma.$queryRaw<SummaryRow[]>(Prisma.sql`
      ${inventory}
      SELECT COUNT(*) AS "totalMedicamentos",
        COALESCE(SUM("stock"), 0) AS "totalUnidades",
         COALESCE(SUM("precioCompra"::double precision * "stock"), 0) AS "valorCompra",
         COALESCE(SUM("precioVenta"::double precision * "stock"), 0) AS "valorVenta",
        COALESCE(SUM(CASE WHEN ${stockBelowMinimum} THEN 1 ELSE 0 END), 0) AS "stockBajo",
        COALESCE(SUM(CASE WHEN ${outOfStock} THEN 1 ELSE 0 END), 0) AS "agotados",
        COALESCE(SUM(CASE WHEN "requiereReceta" THEN 1 ELSE 0 END), 0) AS "productosConReceta",
         AVG(CASE WHEN "precioCompra" > 0 THEN (("precioVenta" - "precioCompra")::double precision / "precioCompra") * 100 ELSE 0 END) AS "margenPromedio",
        COALESCE(SUM(CASE
          WHEN EXISTS (SELECT 1 FROM "Lote" l WHERE l."medicamentoId" = inventario."id" ${lotScope} AND l."cantidad" > 0)
            THEN COALESCE((SELECT SUM(lr."cantidad"::double precision * lr."costoUnitarioCents") FROM "Lote" lr WHERE lr."medicamentoId" = inventario."id" ${riskLotsScope} AND lr."cantidad" > 0 AND lr."fechaVencimiento" <= ${soon}), 0)
          WHEN "fechaVencimiento" <= ${soon} THEN "precioCompra"::double precision * "stock"
          ELSE 0 END), 0) AS "inventarioRiesgo",
        COALESCE(SUM(CASE WHEN ${expired} THEN 1 ELSE 0 END), 0) AS "vencidos",
        COALESCE(SUM(CASE WHEN ${expiringSoon} THEN 1 ELSE 0 END), 0) AS "proximosVencer"
      FROM inventario
    `),
    prisma.$queryRaw<CategoryRow[]>(Prisma.sql`
      ${inventory}
       SELECT "categoria", COUNT(*) AS "cantidad", COALESCE(SUM("precioVenta"::double precision * "stock"), 0) AS "valor"
      FROM inventario GROUP BY "categoria"
    `),
    prisma.$queryRaw<MarginRow[]>(Prisma.sql`
      ${inventory}
       SELECT "nombre", ("precioVenta" - "precioCompra") AS "margen",
         CASE WHEN "precioCompra" > 0 THEN (("precioVenta" - "precioCompra")::double precision / "precioCompra") * 100 ELSE 0 END AS "margenPorcentaje"
      FROM inventario ORDER BY "margenPorcentaje" DESC LIMIT 1
    `),
    prisma.$queryRaw<MarginRow[]>(Prisma.sql`
      ${inventory}
       SELECT "nombre", ("precioVenta" - "precioCompra") AS "margen",
         CASE WHEN "precioCompra" > 0 THEN (("precioVenta" - "precioCompra")::double precision / "precioCompra") * 100 ELSE 0 END AS "margenPorcentaje"
      FROM inventario ORDER BY "margenPorcentaje" ASC LIMIT 1
    `)
  ])

  const summary = summaryRows[0]
  const sortedCount = categories.sort((a, b) => Number(b.cantidad) - Number(a.cantidad))
  const sortedValue = [...categories].sort((a, b) => b.valor - a.valor)
  const totalMedicamentos = Number(summary?.totalMedicamentos ?? 0)
  return {
    totalMedicamentos,
    totalUnidades: Number(summary?.totalUnidades ?? 0),
    valorCompra: Number(summary?.valorCompra ?? 0) / 100,
    valorVenta: Number(summary?.valorVenta ?? 0) / 100,
    stockBajo: Number(summary?.stockBajo ?? 0),
    agotados: Number(summary?.agotados ?? 0),
    vencidos: Number(summary?.vencidos ?? 0),
    proximosVencer: Number(summary?.proximosVencer ?? 0),
    conteoCategorias: sortedCount.map(row => [row.categoria, Number(row.cantidad)] as [string, number]),
    categoriaMasPoblada: sortedCount[0]?.categoria ?? 'N/A',
    categoriaMayorValor: sortedValue[0]?.categoria ?? 'N/A',
    porcentajeReceta: totalMedicamentos ? Math.round(Number(summary?.productosConReceta ?? 0) / totalMedicamentos * 100) : 0,
    margenPromedio: Number(summary?.margenPromedio ?? 0),
    mayorMargen: highestRows[0]
      ? { ...highestRows[0], margen: highestRows[0].margen / 100 }
      : { nombre: 'N/A', margen: 0, margenPorcentaje: 0 },
    menorMargen: lowestRows[0]
      ? { ...lowestRows[0], margen: lowestRows[0].margen / 100 }
      : { nombre: 'N/A', margen: 0, margenPorcentaje: 0 },
    inventarioRiesgo: Number(summary?.inventarioRiesgo ?? 0) / 100
  }
}

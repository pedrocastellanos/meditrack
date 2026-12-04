import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { medicamentosIniciales } from './initialData.js'
import { normalizarNombre } from '@meditrack/shared'

const prisma = new PrismaClient()

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('El seed de demostración está deshabilitado en producción')
  const [existingMedicines, existingBranches] = await Promise.all([
    prisma.medicamento.count(),
    prisma.sucursal.count()
  ])
  if (existingMedicines > 0 || existingBranches > 0) {
    throw new Error('El seed de demostración solo se puede ejecutar en una base vacía; no modifica ni completa bases existentes.')
  }
  const branchName = process.env.DEFAULT_BRANCH_NAME?.trim() || 'Sucursal Principal'
  const branch = await prisma.sucursal.upsert({ where: { nombre: branchName }, create: { nombre: branchName }, update: {} })
  for (const { historialMovimientos, ...medicamento } of medicamentosIniciales) {
    const saved = await prisma.medicamento.create({
      data: {
        ...medicamento,
        precioCompra: Math.round((medicamento.precioCompra + Number.EPSILON) * 100),
        precioVenta: Math.round((medicamento.precioVenta + Number.EPSILON) * 100),
        fechaRegistro: new Date(medicamento.fechaRegistro),
        nombreNormalizado: normalizarNombre(medicamento.nombre),
        presentacionNormalizada: normalizarNombre(medicamento.presentacion),
        laboratorioNormalizado: normalizarNombre(medicamento.laboratorio),
        historialMovimientos: { create: historialMovimientos.map(m => ({ ...m, fecha: new Date(m.fecha), sucursalId: branch.id })) }
      }
    })
    await prisma.stockSucursal.create({
      data: { medicamentoId: saved.id, sucursalId: branch.id, cantidad: saved.stock }
    })
    await prisma.lote.create({
      data: { codigo: medicamento.lote, medicamentoId: saved.id, sucursalId: branch.id, cantidad: saved.stock, fechaVencimiento: medicamento.fechaVencimiento, costoUnitario: Math.round((medicamento.precioCompra + Number.EPSILON) * 100) }
    })
  }
  console.info(`Seed completado: ${medicamentosIniciales.length} medicamentos.`)
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => prisma.$disconnect())

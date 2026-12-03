import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { medicamentosIniciales } from '../../frontend/src/data/initialData.ts'

const prisma = new PrismaClient()

async function main() {
  const branchName = process.env.DEFAULT_BRANCH_NAME?.trim() || 'Sucursal Principal'
  const branch = await prisma.sucursal.upsert({ where: { nombre: branchName }, create: { nombre: branchName }, update: {} })
  for (const { historialMovimientos, ...medicamento } of medicamentosIniciales) {
    const saved = await prisma.medicamento.upsert({
      where: { id: medicamento.id },
      update: {},
      create: { ...medicamento, historialMovimientos: { create: historialMovimientos.map(m => ({ ...m, sucursalId: branch.id })) } }
    })
    await prisma.stockSucursal.upsert({
      where: { medicamentoId_sucursalId: { medicamentoId: saved.id, sucursalId: branch.id } },
      create: { medicamentoId: saved.id, sucursalId: branch.id, cantidad: saved.stock }, update: {}
    })
    await prisma.lote.upsert({
      where: { codigo_medicamentoId_sucursalId: { codigo: medicamento.lote, medicamentoId: saved.id, sucursalId: branch.id } },
      create: { codigo: medicamento.lote, medicamentoId: saved.id, sucursalId: branch.id, cantidad: saved.stock, fechaVencimiento: medicamento.fechaVencimiento, costoUnitario: medicamento.precioCompra },
      update: {}
    })
  }
  console.info(`Seed completado: ${medicamentosIniciales.length} medicamentos.`)
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => prisma.$disconnect())

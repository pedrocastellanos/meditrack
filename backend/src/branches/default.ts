import { prisma } from '../lib/prisma.js'

export async function ensureDefaultBranch() {
  const name = process.env.DEFAULT_BRANCH_NAME?.trim() || 'Sucursal Principal'
  const branch = await prisma.sucursal.upsert({ where: { nombre: name }, create: { nombre: name }, update: {} })
  const products = await prisma.medicamento.findMany({ select: { id: true, stock: true } })
  for (const product of products) {
    await prisma.stockSucursal.upsert({
      where: { medicamentoId_sucursalId: { medicamentoId: product.id, sucursalId: branch.id } },
      create: { medicamentoId: product.id, sucursalId: branch.id, cantidad: product.stock },
      update: {}
    })
  }
  return branch
}

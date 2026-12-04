import { prisma } from '../lib/prisma.js'
import { AppError } from '../errors/AppError.js'

export async function branchForUser(user: { rol: string; sucursalId?: string | null }, requestedId?: string) {
  let branchId = requestedId
  if (user.rol !== 'ADMIN') {
    const assigned = user.sucursalId ?? (await ensureDefaultBranch()).id
    if (requestedId && requestedId !== assigned) throw new AppError(403, 'No tienes acceso a esa sucursal')
    branchId = assigned
  }
  const branch = branchId ? await prisma.sucursal.findUnique({ where: { id: branchId } }) : await ensureDefaultBranch()
  if (!branch?.activa) throw new AppError(404, 'Sucursal no encontrada o inactiva')
  return branch
}

export async function ensureDefaultBranch() {
  const name = process.env.DEFAULT_BRANCH_NAME?.trim() || 'Sucursal Principal'
  const branch = await prisma.sucursal.upsert({ where: { nombre: name }, create: { nombre: name }, update: {} })
  const products = await prisma.medicamento.findMany({ where: { archivadoEn: null }, select: { id: true, stock: true } })
  for (const product of products) {
    await prisma.stockSucursal.upsert({
      where: { medicamentoId_sucursalId: { medicamentoId: product.id, sucursalId: branch.id } },
      create: { medicamentoId: product.id, sucursalId: branch.id, cantidad: product.stock },
      update: {}
    })
  }
  return branch
}

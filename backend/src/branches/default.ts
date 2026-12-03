import { prisma } from '../lib/prisma.js'

export async function branchForUser(user: { rol: string; sucursalId?: string | null }, requestedId?: string) {
  let branchId = requestedId
  if (user.rol !== 'ADMIN') {
    const assigned = user.sucursalId ?? (await ensureDefaultBranch()).id
    if (requestedId && requestedId !== assigned) throw Object.assign(new Error('No tienes acceso a esa sucursal'), { status: 403 })
    branchId = assigned
  }
  const branch = branchId ? await prisma.sucursal.findUnique({ where: { id: branchId } }) : await ensureDefaultBranch()
  if (!branch?.activa) throw Object.assign(new Error('Sucursal no encontrada o inactiva'), { status: 404 })
  return branch
}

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

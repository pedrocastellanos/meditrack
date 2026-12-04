import { randomUUID } from 'node:crypto'
import { prisma } from '../lib/prisma.js'
import { branchForUser } from '../branches/default.js'
import { AppError } from '../errors/AppError.js'

export interface RegistrarMovimientoInput {
  tipo: 'entrada' | 'salida'
  cantidad: number
  motivo: 'Compra a proveedor' | 'Devolución de cliente' | 'Ajuste de inventario' | 'Venta' | 'Producto vencido' | 'Producto dañado' | 'Devolución a proveedor'
  observacion?: string
  sucursalId?: string
  loteId?: string
}

interface Actor {
  id: string
  rol: string
  sucursalId?: string | null
}

export async function registrarMovimiento(medicamentoId: string, data: RegistrarMovimientoInput, user: Actor) {
  if (!['ALMACENERO', 'ADMIN'].includes(user.rol)) throw new AppError(403, 'No tienes permiso para registrar movimientos')
  if (user.sucursalId && data.sucursalId && user.sucursalId !== data.sucursalId) {
    throw new AppError(403, 'No tienes acceso a esa sucursal')
  }
  const { sucursalId: requestedBranchId, ...movementData } = data
  const branch = await branchForUser(user, requestedBranchId)

  return prisma.$transaction(async tx => {
    const medicamento = await tx.medicamento.findFirst({ where: { id: medicamentoId, archivadoEn: null } })
    if (!medicamento) throw new AppError(404, 'Medicamento no encontrado')
    if (movementData.tipo === 'salida' && movementData.cantidad > medicamento.stock) {
      throw new AppError(422, 'Stock insuficiente')
    }
    const stock = await tx.stockSucursal.findUnique({
      where: { medicamentoId_sucursalId: { medicamentoId, sucursalId: branch.id } }
    })
    const branchStock = stock?.cantidad ?? 0
    if (movementData.tipo === 'salida' && movementData.cantidad > branchStock) {
      throw new AppError(422, 'Stock insuficiente en la sucursal')
    }

    const knownLots = await tx.lote.findMany({
      where: { medicamentoId, sucursalId: branch.id },
      orderBy: [{ fechaVencimiento: 'asc' }, { createdAt: 'asc' }]
    })
    const positiveLots = knownLots.filter(lot => lot.cantidad > 0)
    let appliedLotId: string | undefined = movementData.loteId

    if (movementData.tipo === 'entrada' && knownLots.length && !movementData.loteId) {
      throw new AppError(422, 'Selecciona un lote o registra una recepción de compra')
    }
    if (movementData.tipo === 'salida' && movementData.loteId && movementData.motivo !== 'Ajuste de inventario') {
      throw new AppError(422, 'Las salidas normales se asignan automáticamente por FEFO')
    }

    if (movementData.loteId) {
      const selectedLot = await tx.lote.findFirst({
        where: { id: movementData.loteId, medicamentoId, sucursalId: branch.id }
      })
      if (!selectedLot) throw new AppError(400, 'El lote no pertenece al medicamento y sucursal')
      if (movementData.tipo === 'salida') {
        if (selectedLot.fechaVencimiento < new Date().toISOString().slice(0, 10)) {
          throw new AppError(422, 'No se permite retirar unidades vencidas mediante una salida normal')
        }
        if (selectedLot.cantidad < movementData.cantidad) throw new AppError(422, 'Stock insuficiente en el lote')
        await tx.lote.update({ where: { id: selectedLot.id }, data: { cantidad: { decrement: movementData.cantidad } } })
      } else {
        await tx.lote.update({ where: { id: selectedLot.id }, data: { cantidad: { increment: movementData.cantidad } } })
      }
    } else if (movementData.tipo === 'salida' && knownLots.length) {
      let remaining = movementData.cantidad
      const allocatedLots: string[] = []
      const today = new Date().toISOString().slice(0, 10)
      const eligibleLots = positiveLots.filter(lot => lot.fechaVencimiento >= today)
      if (eligibleLots.reduce((sum, lot) => sum + lot.cantidad, 0) < remaining) {
        throw new AppError(422, 'No hay suficientes unidades vigentes por lote')
      }
      for (const lot of eligibleLots) {
        if (!remaining) break
        const decrement = Math.min(remaining, lot.cantidad)
        await tx.lote.update({ where: { id: lot.id }, data: { cantidad: { decrement } } })
        allocatedLots.push(lot.id)
        remaining -= decrement
      }
      appliedLotId = allocatedLots.length === 1 ? allocatedLots[0] : undefined
    }

    const stockResultante = movementData.tipo === 'entrada'
      ? branchStock + movementData.cantidad
      : branchStock - movementData.cantidad
    if (stock) {
      await tx.stockSucursal.update({ where: { id: stock.id }, data: { cantidad: stockResultante } })
    } else {
      await tx.stockSucursal.create({ data: { medicamentoId, sucursalId: branch.id, cantidad: stockResultante } })
    }
    await tx.medicamento.update({
      where: { id: medicamentoId },
      data: { stock: movementData.tipo === 'entrada' ? { increment: movementData.cantidad } : { decrement: movementData.cantidad } }
    })
    await tx.auditoria.create({
      data: {
        usuarioId: user.id, accion: movementData.tipo.toUpperCase(), entidad: 'Medicamento', entidadId: medicamentoId,
        detalle: `${movementData.cantidad} ${movementData.motivo}`
      }
    })
    return tx.movimiento.create({
      data: {
        id: `mov-${randomUUID()}`, medicamentoId, sucursalId: branch.id, usuarioId: user.id,
        ...movementData, loteId: appliedLotId, fecha: new Date(), stockResultante
      }
    })
  })
}

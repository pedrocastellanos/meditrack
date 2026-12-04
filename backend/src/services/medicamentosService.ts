import { randomUUID } from 'node:crypto'
import {
  fechaVencimientoFutura,
  normalizarNombre,
  precioVentaValido,
  type MedicamentoCreate,
  type MedicamentoUpdate
} from '@meditrack/shared'
import { prisma } from '../lib/prisma.js'
import { branchForUser, ensureDefaultBranch } from '../branches/default.js'
import { AppError } from '../errors/AppError.js'
import type { AuthenticatedUser } from '../middleware/auth.js'
import { calcularEstadosInventario } from './inventoryStates.js'

type Actor = Pick<AuthenticatedUser, 'id' | 'rol' | 'sucursalId'>

const withLots = (sucursalId?: string) => ({
  lotes: {
    where: { cantidad: { gt: 0 }, ...(sucursalId ? { sucursalId } : {}) },
    orderBy: [{ fechaVencimiento: 'asc' as const }, { createdAt: 'asc' as const }]
  }
})

const publicMedicine = <T extends { precioCompra: unknown }>(medicine: T) => {
  const { precioCompra: _cost, ...result } = medicine
  return result
}

export async function listarMedicamentos(
  actor: Actor,
  filters: { search?: string; categoria?: string }
) {
  const branch = actor.rol !== 'ADMIN' ? await branchForUser(actor) : null
  const search = filters.search?.trim() ?? ''
  let medicines = await prisma.medicamento.findMany({
    where: {
      archivadoEn: null,
      ...(filters.categoria ? { categoria: filters.categoria } : {}),
      ...(search ? {
        OR: [
          { nombre: { contains: search } },
          { principioActivo: { contains: search } },
          { codigoBarras: { contains: search } },
          { categoria: { contains: search } },
          { laboratorio: { contains: search } },
          { lote: { contains: search } }
        ]
      } : {})
    },
    include: withLots(branch?.id),
    orderBy: { nombre: 'asc' }
  })

  if (branch) {
    const stocks = await prisma.stockSucursal.findMany({
      where: { sucursalId: branch.id },
      select: { medicamentoId: true, cantidad: true }
    })
    const stockByProduct = new Map(stocks.map(stock => [stock.medicamentoId, stock.cantidad]))
    medicines = medicines.map(medicine => ({
      ...medicine,
      stock: stockByProduct.get(medicine.id) ?? 0,
      fechaVencimiento: medicine.lotes[0]?.fechaVencimiento ?? medicine.fechaVencimiento
    }))
  }

  return medicines.map(medicine => {
    const annotated = calcularEstadosInventario({
      ...medicine,
      fechaVencimiento: medicine.lotes[0]?.fechaVencimiento ?? medicine.fechaVencimiento,
      lotes: medicine.lotes
    })
    const { lotes: _lots, ...withoutLots } = annotated
    const result = { ...withoutLots, historialMovimientos: [] }
    return actor.rol === 'ADMIN' ? result : publicMedicine(result)
  })
}

export async function obtenerMedicamento(id: string, actor: Actor) {
  const branch = actor.rol !== 'ADMIN' ? await branchForUser(actor) : null
  const medicine = await prisma.medicamento.findFirst({
    where: { id, archivadoEn: null },
    include: withLots(branch?.id)
  })
  if (!medicine) throw new AppError(404, 'Medicamento no encontrado')

  let stock = medicine.stock
  if (branch) {
    const branchStock = await prisma.stockSucursal.findUnique({
      where: { medicamentoId_sucursalId: { medicamentoId: id, sucursalId: branch.id } }
    })
    stock = branchStock?.cantidad ?? 0
  }
  const annotated = calcularEstadosInventario({
    ...medicine,
    stock,
    fechaVencimiento: medicine.lotes[0]?.fechaVencimiento ?? medicine.fechaVencimiento,
    lotes: medicine.lotes
  })
  const { lotes: _lots, ...withoutLots } = annotated
  const response = { ...withoutLots, historialMovimientos: [] }
  return actor.rol === 'ADMIN' ? response : publicMedicine(response)
}

export async function listarMovimientos(id: string, page: number, pageSize: number, actor: Actor) {
  const branch = actor.rol !== 'ADMIN' ? await branchForUser(actor) : null
  const where = { medicamentoId: id, ...(branch ? { sucursalId: branch.id } : {}) }
  const [items, total] = await prisma.$transaction([
    prisma.movimiento.findMany({
      where,
      orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
      skip: page * pageSize,
      take: pageSize
    }),
    prisma.movimiento.count({ where })
  ])
  return { items, total, page, pageSize }
}

export async function crearMedicamento(input: MedicamentoCreate, actor: Actor) {
  if (!fechaVencimientoFutura(input.fechaVencimiento)) {
    throw new AppError(400, 'La fecha de vencimiento debe ser futura')
  }
  const data = actor.rol === 'ADMIN'
    ? input
    : { ...input, precioCompra: 0, precioVenta: 0, stock: 0 }
  const branch = await ensureDefaultBranch()
  const branches = await prisma.sucursal.findMany({ where: { activa: true }, select: { id: true } })
  const medicine = await prisma.$transaction(async tx => {
    const created = await tx.medicamento.create({
      data: {
        ...data,
        nombreNormalizado: normalizarNombre(data.nombre),
        presentacionNormalizada: normalizarNombre(data.presentacion),
        laboratorioNormalizado: normalizarNombre(data.laboratorio),
        id: `med-${randomUUID()}`,
        fechaRegistro: new Date()
      }
    })
    await tx.stockSucursal.createMany({
      data: branches.map(item => ({
        medicamentoId: created.id,
        sucursalId: item.id,
        cantidad: item.id === branch.id ? created.stock : 0
      }))
    })
    if (actor.rol === 'ADMIN' && created.stock > 0) {
      const lot = await tx.lote.create({
        data: {
          codigo: created.lote,
          medicamentoId: created.id,
          sucursalId: branch.id,
          cantidad: created.stock,
          fechaVencimiento: created.fechaVencimiento,
          costoUnitario: created.precioCompra
        }
      })
      await tx.movimiento.create({
        data: {
          id: `mov-${randomUUID()}`,
          medicamentoId: created.id,
          sucursalId: branch.id,
          usuarioId: actor.id,
          loteId: lot.id,
          tipo: 'entrada',
          cantidad: created.stock,
          motivo: 'Stock inicial',
          fecha: new Date(),
          stockResultante: created.stock
        }
      })
    }
    await tx.auditoria.create({
      data: { usuarioId: actor.id, accion: 'CREATE', entidad: 'Medicamento', entidadId: created.id }
    })
    return created
  })
  return {
    ...calcularEstadosInventario({ ...medicine, lotes: [] }),
    historialMovimientos: []
  }
}

export async function actualizarMedicamento(id: string, input: MedicamentoUpdate, actor: Actor) {
  if (actor.rol === 'ALMACENERO' && ('precioCompra' in input || 'precioVenta' in input)) {
    throw new AppError(403, 'El almacenero no puede modificar precios ni costos')
  }
  if (input.fechaVencimiento !== undefined && !fechaVencimientoFutura(input.fechaVencimiento)) {
    throw new AppError(400, 'La fecha de vencimiento debe ser futura')
  }
  if ('stock' in input) {
    throw new AppError(400, 'El stock se modifica mediante movimientos o recepción de compras')
  }
  if (Object.keys(input).length === 0) throw new AppError(400, 'Debe enviar al menos un campo')

  const current = await prisma.medicamento.findFirst({ where: { id, archivadoEn: null } })
  if (!current) throw new AppError(404, 'Medicamento no encontrado')
  const precioCompra = input.precioCompra ?? current.precioCompra
  const precioVenta = input.precioVenta ?? current.precioVenta
  if (!precioVentaValido(precioCompra, precioVenta)) {
    throw new AppError(400, 'El precio de venta debe ser mayor al precio de compra')
  }

  const trackedLots = await prisma.lote.findMany({ where: { medicamentoId: id } })
  const changesLot = (input.lote !== undefined && input.lote !== current.lote) ||
    (input.fechaVencimiento !== undefined && input.fechaVencimiento !== current.fechaVencimiento)
  if (changesLot && trackedLots.length > 1) {
    throw new AppError(409, 'Este medicamento tiene varios lotes; edita cada lote desde Abastecimiento')
  }
  const updated = await prisma.$transaction(async tx => {
    const result = await tx.medicamento.update({
      where: { id },
      data: {
        ...input,
        ...(input.nombre !== undefined ? { nombreNormalizado: normalizarNombre(input.nombre) } : {}),
        ...(input.presentacion !== undefined ? { presentacionNormalizada: normalizarNombre(input.presentacion) } : {}),
        ...(input.laboratorio !== undefined ? { laboratorioNormalizado: normalizarNombre(input.laboratorio) } : {})
      }
    })
    if (trackedLots.length === 1 && input.lote && input.lote !== current.lote) {
      await tx.lote.update({ where: { id: trackedLots[0].id }, data: { codigo: input.lote } })
    }
    if (trackedLots.length === 1 && input.fechaVencimiento && input.fechaVencimiento !== current.fechaVencimiento) {
      await tx.lote.update({
        where: { id: trackedLots[0].id },
        data: { fechaVencimiento: input.fechaVencimiento }
      })
    }
    await tx.auditoria.create({
      data: {
        usuarioId: actor.id,
        accion: 'UPDATE',
        entidad: 'Medicamento',
        entidadId: id,
        detalle: JSON.stringify(input)
      }
    })
    return result
  })
  const currentLots = await prisma.lote.findMany({
    where: { medicamentoId: id, cantidad: { gt: 0 } },
    select: { cantidad: true, fechaVencimiento: true },
    orderBy: [{ fechaVencimiento: 'asc' }, { createdAt: 'asc' }]
  })
  const annotated = calcularEstadosInventario({
    ...updated,
    fechaVencimiento: currentLots[0]?.fechaVencimiento ?? updated.fechaVencimiento,
    lotes: currentLots
  })
  return actor.rol === 'ADMIN'
    ? { ...annotated, historialMovimientos: [] }
    : { ...publicMedicine(annotated), historialMovimientos: [] }
}

export async function archivarMedicamento(id: string, actor: Actor) {
  await prisma.$transaction(async tx => {
    const medicine = await tx.medicamento.findFirst({ where: { id, archivadoEn: null } })
    if (!medicine) throw new AppError(404, 'Medicamento no encontrado')
    const stockInLots = await tx.lote.count({ where: { medicamentoId: id, cantidad: { gt: 0 } } })
    if (medicine.stock > 0 || stockInLots > 0) {
      throw new AppError(409, 'No se puede archivar mientras exista stock; agótalo o transfiérelo primero')
    }
    const archived = await tx.medicamento.updateMany({
      where: { id, archivadoEn: null },
      data: { archivadoEn: new Date() }
    })
    if (!archived.count) throw new AppError(404, 'Medicamento no encontrado')
    await tx.auditoria.create({
      data: { usuarioId: actor.id, accion: 'ARCHIVE', entidad: 'Medicamento', entidadId: id }
    })
  })
}

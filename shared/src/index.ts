import { z } from 'zod'

export const fechaIsoSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}, 'Fecha inválida')

export const medicamentoFieldsSchema = z.object({
  nombre: z.string().trim().min(3, 'Mínimo 3 caracteres').max(160),
  principioActivo: z.string().trim().min(1, 'Campo requerido').max(160),
  categoria: z.string().trim().min(1).max(80),
  presentacion: z.string().trim().min(1).max(80),
  laboratorio: z.string().trim().min(1).max(160),
  precioCompra: z.number().nonnegative().max(100_000_000),
  precioVenta: z.number().nonnegative().max(100_000_000),
  stock: z.number().int().nonnegative().max(2_000_000_000),
  stockMinimo: z.number().int().nonnegative().max(2_000_000_000),
  fechaVencimiento: fechaIsoSchema,
  lote: z.string().trim().min(4, 'Mínimo 4 caracteres').max(100),
  requiereReceta: z.boolean(),
  ubicacion: z.string().max(200),
  notas: z.string().max(2000),
  codigoBarras: z.string().trim().max(64).nullable().optional().transform(value => value === '' ? null : value)
})

export const precioVentaValido = (precioCompra: number, precioVenta: number) =>
  precioCompra === 0 || precioVenta === 0 || precioVenta > precioCompra

export const fechaVencimientoFutura = (fecha: string, ahora = new Date()) => {
  const hoy = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`
  return fecha > hoy
}

export const diasHastaFecha = (fecha: string, hoy = new Date()) => {
  const fechaDia = Date.parse(`${fecha}T00:00:00.000Z`)
  const hoyIso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`
  const hoyDia = Date.parse(`${hoyIso}T00:00:00.000Z`)
  return Math.round((fechaDia - hoyDia) / 86_400_000)
}

export const normalizarNombre = (value: string) => value.normalize('NFC').trim().toLocaleLowerCase('es')

export const medicamentoCreateSchema = medicamentoFieldsSchema.extend({
  precioCompra: z.number().nonnegative().max(100_000_000).default(0),
  precioVenta: z.number().nonnegative().max(100_000_000).default(0),
  ubicacion: z.string().max(200).default(''),
  notas: z.string().max(2000).default('')
}).refine(data => precioVentaValido(data.precioCompra, data.precioVenta), {
  message: 'El precio de venta debe ser mayor al de compra',
  path: ['precioVenta']
})

export const medicamentoUpdateSchema = medicamentoFieldsSchema.omit({ stock: true }).partial()

export type MedicamentoCreate = z.infer<typeof medicamentoCreateSchema>
export type MedicamentoUpdate = z.infer<typeof medicamentoUpdateSchema>

export const movimientoSchema = z.object({
  id: z.string(),
  tipo: z.enum(['entrada', 'salida']),
  cantidad: z.number(),
  motivo: z.string(),
  observacion: z.string().nullable().optional(),
  fecha: z.string(),
  stockResultante: z.number(),
  usuarioId: z.string().nullable().optional(),
  sucursalId: z.string().nullable().optional(),
  loteId: z.string().nullable().optional()
})

export const medicamentoSchema = z.object({
  id: z.string(),
  nombre: medicamentoFieldsSchema.shape.nombre,
  principioActivo: medicamentoFieldsSchema.shape.principioActivo,
  categoria: medicamentoFieldsSchema.shape.categoria,
  presentacion: medicamentoFieldsSchema.shape.presentacion,
  laboratorio: medicamentoFieldsSchema.shape.laboratorio,
  precioCompra: medicamentoFieldsSchema.shape.precioCompra.optional(),
  precioVenta: medicamentoFieldsSchema.shape.precioVenta,
  stock: medicamentoFieldsSchema.shape.stock,
  stockMinimo: medicamentoFieldsSchema.shape.stockMinimo,
  fechaVencimiento: fechaIsoSchema,
  lote: medicamentoFieldsSchema.shape.lote,
  requiereReceta: z.boolean(),
  ubicacion: medicamentoFieldsSchema.shape.ubicacion,
  notas: medicamentoFieldsSchema.shape.notas,
  fechaRegistro: z.string(),
  historialMovimientos: z.array(movimientoSchema).default([]),
  codigoBarras: z.string().nullable().optional(),
  estadoStock: z.enum(['normal', 'bajo', 'agotado']),
  estadoVencimiento: z.enum(['vigente', 'próximo a vencer', 'vencido']),
  diasParaVencer: z.number()
})

export const paymentMethodSchema = z.enum(['EFECTIVO', 'TARJETA', 'TRANSFERENCIA'])
export const userRoleSchema = z.enum(['CAJERO', 'ALMACENERO', 'ADMIN'])
export const crearVentaSchema = z.object({
  sucursalId: z.string().optional(),
  items: z.array(z.object({ medicamentoId: z.string().min(1), cantidad: z.number().int().positive().max(2_000_000_000) })).min(1),
  pagos: z.array(z.object({ metodo: paymentMethodSchema, monto: z.number().positive().max(2_000_000_000), referencia: z.string().max(160).optional() })).min(1),
  descuentoPorcentaje: z.number().min(0).max(100).default(0),
  clienteNombre: z.string().trim().max(160).optional(),
  recetaRef: z.string().trim().max(160).optional()
})
export const sucursalSchema = z.object({
  id: z.string(), nombre: z.string(), activa: z.boolean().optional(), predeterminada: z.boolean().optional()
})
export const detalleVentaSchema = z.object({
  id: z.string(), medicamentoId: z.string(), loteId: z.string().nullable().optional(), nombre: z.string(),
  cantidad: z.number(), precioUnitario: z.number(), costoUnitario: z.number().optional(),
  descuento: z.number(), total: z.number()
})
export const pagoVentaSchema = z.object({
  id: z.string(), metodo: paymentMethodSchema, monto: z.number(), referencia: z.string().nullable().optional()
})
export const ventaSchema = z.object({
  id: z.string(), numero: z.string(), usuarioId: z.string(), sucursalId: z.string(), fecha: z.string(), estado: z.string(),
  clienteNombre: z.string().nullable().optional(), subtotal: z.number(), descuento: z.number(), impuesto: z.number(),
  total: z.number(), moneda: z.string(), items: z.array(detalleVentaSchema), pagos: z.array(pagoVentaSchema),
  usuario: z.object({ id: z.string().optional(), nombre: z.string() }).optional(), sucursal: sucursalSchema.optional()
})
export const loteInventarioSchema = z.object({
  id: z.string(), codigo: z.string(), medicamentoId: z.string(), sucursalId: z.string(), cantidad: z.number(),
  fechaVencimiento: z.string(), costoUnitario: z.number().optional(),
  medicamento: z.object({ id: z.string(), nombre: z.string(), codigoBarras: z.string().nullable().optional() }),
  sucursal: sucursalSchema
})
export const compraInventarioSchema = z.object({
  id: z.string(), fecha: z.string(), total: z.number(), proveedor: z.object({ id: z.string(), nombre: z.string() }),
  sucursal: sucursalSchema,
  items: z.array(z.object({
    id: z.string(), cantidad: z.number(), costoUnitario: z.number().optional(),
    medicamento: z.object({ id: z.string(), nombre: z.string() }),
    lote: z.object({ id: z.string(), codigo: z.string(), costoUnitario: z.number().optional() })
  }))
})
export const transferenciaInventarioSchema = z.object({
  id: z.string(), motivo: z.string(), fecha: z.string(), origen: sucursalSchema, destino: sucursalSchema,
  usuario: z.object({ nombre: z.string() }).optional(),
  items: z.array(z.object({
    id: z.string(), medicamentoId: z.string(), medicamento: z.object({ id: z.string().optional(), nombre: z.string() }),
    codigoLote: z.string().nullable().optional(), cantidad: z.number(), costoUnitario: z.number().nullable().optional()
  }))
})
export const auditoriaEntrySchema = z.object({
  id: z.string(), usuarioId: z.string().nullable().optional(), accion: z.string(), entidad: z.string(),
  entidadId: z.string().nullable().optional(), detalle: z.string().nullable().optional(), ip: z.string().nullable().optional(),
  createdAt: z.string()
})
export const reporteVentasSchema = z.object({
  desde: z.string(), hasta: z.string(), numeroVentas: z.number(), ingresos: z.number(), costo: z.number(), margen: z.number(),
  porProducto: z.array(z.object({ medicamentoId: z.string(), nombre: z.string(), unidades: z.number(), ingresos: z.number() })),
  ventas: z.array(ventaSchema)
})

export type Movimiento = z.infer<typeof movimientoSchema>
export type Medicamento = z.infer<typeof medicamentoSchema>
export type MedicamentoFormData = z.infer<typeof medicamentoFieldsSchema>
export type PaymentMethod = z.infer<typeof paymentMethodSchema>
export type UserRole = z.infer<typeof userRoleSchema>
export type CrearVenta = z.infer<typeof crearVentaSchema>
export type Sucursal = z.infer<typeof sucursalSchema>
export type DetalleVenta = z.infer<typeof detalleVentaSchema>
export type PagoVenta = z.infer<typeof pagoVentaSchema>
export type Venta = z.infer<typeof ventaSchema>
export type LoteInventario = z.infer<typeof loteInventarioSchema>
export type CompraInventario = z.infer<typeof compraInventarioSchema>
export type TransferenciaInventario = z.infer<typeof transferenciaInventarioSchema>
export type AuditoriaEntry = z.infer<typeof auditoriaEntrySchema>
export type ReporteVentas = z.infer<typeof reporteVentasSchema>

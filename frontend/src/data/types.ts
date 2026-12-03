export interface Movimiento {
  id: string
  tipo: 'entrada' | 'salida'
  cantidad: number
  motivo: string
  fecha: string
  stockResultante: number
}

export type UserRole = 'CAJERO' | 'ALMACENERO' | 'ADMIN'
export type PaymentMethod = 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA'

export interface Sucursal { id: string; nombre: string; activa?: boolean; predeterminada?: boolean }

export interface DetalleVenta {
  id: string; medicamentoId: string; loteId?: string | null; nombre: string
  cantidad: number; precioUnitario: number; costoUnitario?: number; descuento: number; total: number
}

export interface PagoVenta { id: string; metodo: PaymentMethod; monto: number; referencia?: string | null }

export interface Venta {
  id: string; numero: string; usuarioId: string; sucursalId: string; fecha: string; estado: string
  clienteNombre?: string | null; subtotal: number; descuento: number; impuesto: number; total: number; moneda: string
  items: DetalleVenta[]; pagos: PagoVenta[]; usuario?: { id?: string; nombre: string }; sucursal?: Sucursal
}

export interface LoteInventario {
  id: string; codigo: string; medicamentoId: string; sucursalId: string; cantidad: number
  fechaVencimiento: string; costoUnitario?: number
  medicamento: { id: string; nombre: string; codigoBarras?: string | null }; sucursal: Sucursal
}

export interface CompraInventario {
  id: string; fecha: string; total: number; proveedor: { id: string; nombre: string }; sucursal: Sucursal
  items: { id: string; cantidad: number; costoUnitario?: number; medicamento: { id: string; nombre: string }; lote: { id: string; codigo: string; costoUnitario?: number } }[]
}

export interface TransferenciaInventario {
  id: string; motivo: string; fecha: string; origen: Sucursal; destino: Sucursal
  usuario?: { nombre: string }
  items: { id: string; medicamentoId: string; medicamento: { id?: string; nombre: string }; codigoLote?: string | null; cantidad: number; costoUnitario?: number | null }[]
}

export interface AuditoriaEntry {
  id: string; usuarioId?: string | null; accion: string; entidad: string; entidadId?: string | null
  detalle?: string | null; ip?: string | null; createdAt: string
}

export interface ReporteVentas {
  desde: string; hasta: string; numeroVentas: number; ingresos: number; costo: number; margen: number
  porProducto: { medicamentoId: string; nombre: string; unidades: number; ingresos: number }[]; ventas: Venta[]
}

export interface Medicamento {
  id: string
  nombre: string
  principioActivo: string
  categoria: string
  presentacion: string
  laboratorio: string
  precioCompra: number
  precioVenta: number
  stock: number
  stockMinimo: number
  fechaVencimiento: string
  lote: string
  requiereReceta: boolean
  ubicacion: string
  notas: string
  fechaRegistro: string
  historialMovimientos: Movimiento[]
  codigoBarras?: string | null
}

export interface MedicamentoFormData {
  nombre: string
  principioActivo: string
  categoria: string
  presentacion: string
  laboratorio: string
  precioCompra: number
  precioVenta: number
  stock: number
  stockMinimo: number
  fechaVencimiento: string
  lote: string
  requiereReceta: boolean
  ubicacion: string
  notas: string
  codigoBarras?: string | null
}

export type SortField = 'nombre' | 'precioVenta' | 'stock' | 'fechaVencimiento' | 'fechaRegistro'
export type SortDirection = 'asc' | 'desc'

export interface FilterState {
  texto: string
  categoria: string
  estadoStock: string
  estadoVencimiento: string
  requiereReceta: string
  precioMin: number
  precioMax: number
  sortField: SortField
  sortDirection: SortDirection
}

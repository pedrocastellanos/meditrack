export type {
  AuditoriaEntry,
  CompraInventario,
  CrearVenta,
  DetalleVenta,
  LoteInventario,
  Medicamento,
  MedicamentoFormData,
  Movimiento,
  PagoVenta,
  PaymentMethod,
  ReporteVentas,
  Sucursal,
  TransferenciaInventario,
  UserRole,
  Venta
} from '@meditrack/shared'

export type SortField = 'nombre' | 'precioVenta' | 'stock' | 'fechaVencimiento' | 'fechaRegistro'
export type SortDirection = 'asc' | 'desc'

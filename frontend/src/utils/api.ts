import type { AuditoriaEntry, CompraInventario, LoteInventario, Medicamento, MedicamentoFormData, Movimiento, PaymentMethod, ReporteVentas, Sucursal, TransferenciaInventario, Venta } from '@/data/types'

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000/api').replace(/\/$/, '')

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...init?.headers }
    })
  } catch {
    throw new Error('No se pudo conectar con la API. Comprueba que el backend esté iniciado.')
  }

  if (!response.ok) {
    if (response.status === 401 && typeof window !== 'undefined') window.dispatchEvent(new Event('meditrack:unauthorized'))
    const body = await response.json().catch(() => null) as { error?: string } | null
    throw new Error(body?.error ?? `Error de API (${response.status})`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export const api = {
  session: () => request<{ user: { id: string; nombre: string; email: string; rol: 'CAJERO' | 'ALMACENERO' | 'ADMIN'; sucursalId?: string | null } }>('/auth/me'),
  login: (email: string, password: string) => request<{ user: { id: string; nombre: string; email: string; rol: 'CAJERO' | 'ALMACENERO' | 'ADMIN'; sucursalId?: string | null } }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  cambiarContrasena: (actual: string, nueva: string) => request<void>('/auth/password', { method: 'POST', body: JSON.stringify({ actual, nueva }) }),
  listarSesiones: () => request<{ id: string; createdAt: string; expiraEn: string; actual: boolean }[]>('/auth/sessions'),
  revocarSesion: (id: string) => request<void>(`/auth/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listarUsuarios: () => request<{ id: string; nombre: string; email: string; rol: string; activo: boolean; createdAt: string }[]>('/auth/users'),
  crearUsuario: (data: { nombre: string; email: string; password: string; rol: 'CAJERO' | 'ALMACENERO' | 'ADMIN'; sucursalId?: string }) => request('/auth/users', { method: 'POST', body: JSON.stringify(data) }),
  actualizarUsuario: (id: string, data: { rol?: 'CAJERO' | 'ALMACENERO' | 'ADMIN'; activo?: boolean; password?: string; sucursalId?: string | null }) => request(`/auth/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
  listarAuditoria: () => request<AuditoriaEntry[]>('/auditoria'),
  crearRespaldo: () => request<{ nombre: string; bytes: number; creadoEn: string }>('/admin/backups', { method: 'POST' }),
  listarRespaldos: () => request<{ name: string; size: number }[]>('/admin/backups'),
  descargarRespaldo: async (name: string) => {
    const response = await fetch(`${API_BASE_URL}/admin/backups/${encodeURIComponent(name)}`, { credentials: 'include' })
    if (!response.ok) throw new Error('No se pudo descargar el respaldo')
    return response.blob()
  },
  listarMedicamentos: () => request<Medicamento[]>('/medicamentos'),
  obtenerDashboard: () => request<{
    totalMedicamentos: number; totalUnidades: number; valorCompra: number; valorVenta: number
    stockBajo: number; agotados: number; vencidos: number; proximosVencer: number
    conteoCategorias: [string, number][]; categoriaMasPoblada: string; categoriaMayorValor: string
    porcentajeReceta: number; margenPromedio: number
    mayorMargen: { nombre: string; margen: number; margenPorcentaje: number }
    menorMargen: { nombre: string; margen: number; margenPorcentaje: number }
    inventarioRiesgo: number
  }>('/dashboard'),
  obtenerAlertas: () => request<{ stockBajo: Medicamento[]; agotados: Medicamento[]; vencidos: Medicamento[]; proximosVencer: Medicamento[] }>('/alertas'),
  posConfig: () => request<{ moneda: string; impuestoPorcentaje: number; descuentoMaximoCajero: number }>('/pos/config'),
  cajaActual: () => request<{ id: string; apertura: number; cierreEsperado: number; sucursalId: string; movimientos: { id: string; tipo: string; monto: number; motivo: string }[] } | null>('/pos/caja/actual'),
  abrirCaja: (montoInicial: number, sucursalId?: string) => request('/pos/caja/abrir', { method: 'POST', body: JSON.stringify({ montoInicial, sucursalId }) }),
  cerrarCaja: (montoDeclarado: number) => request<{ diferencia: number }>('/pos/caja/cerrar', { method: 'POST', body: JSON.stringify({ montoDeclarado }) }),
  registrarMovimientoCaja: (tipo: 'ENTRADA' | 'SALIDA', monto: number, motivo: string) => request('/pos/caja/movimientos', { method: 'POST', body: JSON.stringify({ tipo, monto, motivo }) }),
  crearVenta: (data: { items: { medicamentoId: string; cantidad: number }[]; pagos: { metodo: PaymentMethod; monto: number; referencia?: string }[]; descuentoPorcentaje: number; clienteNombre?: string; recetaRef?: string; sucursalId?: string }) => request<Venta>('/pos/ventas', { method: 'POST', body: JSON.stringify(data) }),
  listarVentas: () => request<Venta[]>('/pos/ventas'),
  obtenerVenta: (id: string) => request<Venta>(`/pos/ventas/${encodeURIComponent(id)}`),
  anularVenta: (id: string, motivo: string) => request(`/pos/ventas/${encodeURIComponent(id)}/anular`, { method: 'POST', body: JSON.stringify({ motivo }) }),
  devolverVenta: (id: string, data: { motivo: string; metodoReembolso: 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA'; items: { detalleVentaId: string; cantidad: number }[] }) => request(`/pos/ventas/${encodeURIComponent(id)}/devoluciones`, { method: 'POST', body: JSON.stringify(data) }),
  listarSucursales: (incluirInactivas = false) => request<Sucursal[]>(`/sucursales${incluirInactivas ? '?incluirInactivas=true' : ''}`),
  inventarioSucursal: (id: string) => request<Medicamento[]>(`/sucursales/${encodeURIComponent(id)}/inventario`),
  crearSucursal: (nombre: string) => request('/sucursales', { method: 'POST', body: JSON.stringify({ nombre }) }),
  actualizarSucursal: (id: string, data: { nombre?: string; activa?: boolean }) => request(`/sucursales/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
  listarTransferencias: (sucursalId?: string) => request<TransferenciaInventario[]>(`/transferencias${sucursalId ? `?sucursalId=${encodeURIComponent(sucursalId)}` : ''}`),
  crearTransferencia: (origenId: string, data: { destinoId: string; motivo: string; items: { medicamentoId: string; cantidad: number }[] }) => request<TransferenciaInventario>(`/sucursales/${encodeURIComponent(origenId)}/transferencias`, { method: 'POST', body: JSON.stringify(data) }),
  listarLotes: (sucursalId?: string) => request<LoteInventario[]>(`/lotes${sucursalId ? `?sucursalId=${encodeURIComponent(sucursalId)}` : ''}`),
  actualizarLote: (id: string, data: { codigo?: string; cantidad?: number; fechaVencimiento?: string; costoUnitario?: number }) => request(`/lotes/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
  listarProveedores: (incluirInactivos = false) => request<{ id: string; nombre: string; email?: string; telefono?: string; activo?: boolean }[]>(`/proveedores${incluirInactivos ? '?incluirInactivos=true' : ''}`),
  crearProveedor: (data: { nombre: string; email?: string; telefono?: string }) => request('/proveedores', { method: 'POST', body: JSON.stringify(data) }),
  actualizarProveedor: (id: string, data: { nombre?: string; email?: string; telefono?: string; activo?: boolean }) => request(`/proveedores/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
  crearCompra: (data: { proveedorId: string; sucursalId?: string; items: { medicamentoId: string; codigoLote: string; cantidad: number; fechaVencimiento: string; costoUnitario?: number }[] }) => request('/compras', { method: 'POST', body: JSON.stringify(data) }),
  listarCompras: () => request<CompraInventario[]>('/compras'),
  reporteVentas: (from: string, to: string, sucursalId?: string) => request<ReporteVentas>(`/reportes/ventas?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${sucursalId ? `&sucursalId=${encodeURIComponent(sucursalId)}` : ''}`),
  crearMedicamento: (data: MedicamentoFormData) => request<Medicamento>('/medicamentos', { method: 'POST', body: JSON.stringify(data) }),
  actualizarMedicamento: (id: string, data: Partial<MedicamentoFormData>) => request<Medicamento>(`/medicamentos/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) }),
  eliminarMedicamento: (id: string) => request<void>(`/medicamentos/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  registrarMovimiento: (id: string, tipo: Movimiento['tipo'], cantidad: number, motivo: string) =>
    request<Movimiento>(`/medicamentos/${encodeURIComponent(id)}/movimientos`, { method: 'POST', body: JSON.stringify({ tipo, cantidad, motivo }) })
}

import type { Medicamento, MedicamentoFormData, Movimiento } from '@/data/types'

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
    const body = await response.json().catch(() => null) as { error?: string } | null
    throw new Error(body?.error ?? `Error de API (${response.status})`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export const api = {
  session: () => request<{ user: { id: string; nombre: string; email: string; rol: 'CAJERO' | 'ALMACENERO' | 'ADMIN' } }>('/auth/me'),
  login: (email: string, password: string) => request<{ user: { id: string; nombre: string; email: string; rol: 'CAJERO' | 'ALMACENERO' | 'ADMIN' } }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  listarUsuarios: () => request<{ id: string; nombre: string; email: string; rol: string; activo: boolean; createdAt: string }[]>('/auth/users'),
  crearUsuario: (data: { nombre: string; email: string; password: string; rol: 'CAJERO' | 'ALMACENERO' | 'ADMIN' }) => request('/auth/users', { method: 'POST', body: JSON.stringify(data) }),
  actualizarUsuario: (id: string, data: { rol?: 'CAJERO' | 'ALMACENERO' | 'ADMIN'; activo?: boolean; password?: string }) => request(`/auth/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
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
  abrirCaja: (montoInicial: number) => request('/pos/caja/abrir', { method: 'POST', body: JSON.stringify({ montoInicial }) }),
  cerrarCaja: (montoDeclarado: number) => request<{ diferencia: number }>('/pos/caja/cerrar', { method: 'POST', body: JSON.stringify({ montoDeclarado }) }),
  registrarMovimientoCaja: (tipo: 'ENTRADA' | 'SALIDA', monto: number, motivo: string) => request('/pos/caja/movimientos', { method: 'POST', body: JSON.stringify({ tipo, monto, motivo }) }),
  crearVenta: (data: { items: { medicamentoId: string; cantidad: number }[]; pagos: { metodo: 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA'; monto: number; referencia?: string }[]; descuentoPorcentaje: number; clienteNombre?: string; recetaRef?: string }) => request<Record<string, any>>('/pos/ventas', { method: 'POST', body: JSON.stringify(data) }),
  listarVentas: () => request<Record<string, any>[]>('/pos/ventas'),
  obtenerVenta: (id: string) => request<Record<string, any>>(`/pos/ventas/${encodeURIComponent(id)}`),
  anularVenta: (id: string) => request(`/pos/ventas/${encodeURIComponent(id)}/anular`, { method: 'POST' }),
  devolverVenta: (id: string, data: { motivo: string; metodoReembolso: 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA'; items: { detalleVentaId: string; cantidad: number }[] }) => request(`/pos/ventas/${encodeURIComponent(id)}/devoluciones`, { method: 'POST', body: JSON.stringify(data) }),
  crearMedicamento: (data: MedicamentoFormData) => request<Medicamento>('/medicamentos', { method: 'POST', body: JSON.stringify(data) }),
  actualizarMedicamento: (id: string, data: Partial<MedicamentoFormData>) => request<Medicamento>(`/medicamentos/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) }),
  eliminarMedicamento: (id: string) => request<void>(`/medicamentos/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  registrarMovimiento: (id: string, tipo: Movimiento['tipo'], cantidad: number, motivo: string) =>
    request<Movimiento>(`/medicamentos/${encodeURIComponent(id)}/movimientos`, { method: 'POST', body: JSON.stringify({ tipo, cantidad, motivo }) })
}

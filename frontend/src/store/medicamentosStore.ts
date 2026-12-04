import { create } from 'zustand'
import type { Medicamento, Movimiento, MedicamentoFormData } from '@/data/types'
import { api } from '@/utils/api'

type DashboardData = Awaited<ReturnType<typeof api.obtenerDashboard>>
type AlertasData = Awaited<ReturnType<typeof api.obtenerAlertas>>

interface MedicamentosState {
  medicamentos: Medicamento[]
  cargando: boolean
  error: string | null
  dashboard: DashboardData | null
  dashboardCargando: boolean
  dashboardError: string | null
  alertas: AlertasData | null
  alertasCargando: boolean
  alertasError: string | null
  loadInitialData: () => Promise<void>
  loadDashboard: (signal?: AbortSignal) => Promise<void>
  loadAlertas: (signal?: AbortSignal) => Promise<void>
  refreshDerivedData: () => Promise<void>
  agregarMedicamento: (data: MedicamentoFormData) => Promise<void>
  actualizarMedicamento: (id: string, data: Partial<MedicamentoFormData>) => Promise<void>
  eliminarMedicamento: (id: string) => Promise<void>
  registrarMovimiento: (medicamentoId: string, tipo: Movimiento['tipo'], cantidad: number, motivo: string, observacion?: string, loteId?: string) => Promise<void>
}

export const useMedicamentosStore = create<MedicamentosState>((set, get) => ({
  medicamentos: [],
  cargando: false,
  error: null,
  dashboard: null,
  dashboardCargando: false,
  dashboardError: null,
  alertas: null,
  alertasCargando: false,
  alertasError: null,

  loadInitialData: async () => {
    if (get().cargando) return
    set({ cargando: true, error: null })
    try {
      set({ medicamentos: await api.listarMedicamentos(), cargando: false })
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'No se pudo cargar el inventario', cargando: false })
    }
  },

  loadDashboard: async (signal) => {
    set({ dashboardCargando: true, dashboardError: null })
    try {
      const dashboard = await api.obtenerDashboard(signal)
      if (!signal?.aborted) set({ dashboard, dashboardCargando: false })
    } catch (error) {
      if (!signal?.aborted) set({
        dashboardError: error instanceof Error ? error.message : 'No se pudieron cargar las estadísticas',
        dashboardCargando: false
      })
    }
  },

  loadAlertas: async (signal) => {
    set({ alertasCargando: true, alertasError: null })
    try {
      const alertas = await api.obtenerAlertas(signal)
      if (!signal?.aborted) set({ alertas, alertasCargando: false })
    } catch (error) {
      if (!signal?.aborted) set({
        alertasError: error instanceof Error ? error.message : 'No se pudieron cargar las alertas',
        alertasCargando: false
      })
    }
  },

  refreshDerivedData: async () => {
    const state = get()
    await Promise.all([
      state.dashboard ? state.loadDashboard() : Promise.resolve(),
      state.alertas ? state.loadAlertas() : Promise.resolve()
    ])
  },

  agregarMedicamento: async (data) => {
    const nuevo = await api.crearMedicamento(data)
    set((state) => ({ medicamentos: [...state.medicamentos, nuevo], error: null }))
    void get().refreshDerivedData()
  },

  actualizarMedicamento: async (id, data) => {
    const actualizado = await api.actualizarMedicamento(id, data)
    set((state) => ({ medicamentos: state.medicamentos.map((m) => m.id === id ? actualizado : m), error: null }))
    void get().refreshDerivedData()
  },

  eliminarMedicamento: async (id) => {
    await api.eliminarMedicamento(id)
    set((state) => ({ medicamentos: state.medicamentos.filter((m) => m.id !== id), error: null }))
    void get().refreshDerivedData()
  },

  registrarMovimiento: async (medicamentoId, tipo, cantidad, motivo, observacion, loteId) => {
    let movimiento: Movimiento
    try {
      if (observacion === undefined && loteId === undefined) {
        movimiento = await api.registrarMovimiento(medicamentoId, tipo, cantidad, motivo)
      } else {
        movimiento = await api.registrarMovimiento(medicamentoId, tipo, cantidad, motivo, observacion, loteId)
      }
    } catch (error) {
      try {
        const latest = await api.obtenerMedicamento(medicamentoId)
        set(state => ({ medicamentos: state.medicamentos.map(m => m.id === medicamentoId ? latest : m) }))
        void get().refreshDerivedData()
      } catch { /* Keep the original mutation error if refresh also fails. */ }
      throw error
    }
    set((state) => ({
      medicamentos: state.medicamentos.map((m) => m.id === medicamentoId
        ? { ...m, stock: movimiento.stockResultante, historialMovimientos: [...m.historialMovimientos, movimiento] }
        : m),
      error: null
    }))
    void get().refreshDerivedData()
  }
}))

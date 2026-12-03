import { create } from 'zustand'
import { api } from '@/utils/api'

export interface SessionUser { id: string; nombre: string; email: string; rol: 'CAJERO' | 'ALMACENERO' | 'ADMIN'; sucursalId?: string | null }

interface AuthState {
  usuario: SessionUser | null
  verificando: boolean
  error: string | null
  verificarSesion: () => Promise<void>
  iniciarSesion: (email: string, password: string) => Promise<void>
  cerrarSesion: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
  usuario: null, verificando: true, error: null,
  verificarSesion: async () => {
    try { const { user } = await api.session(); set({ usuario: user, verificando: false, error: null }) }
    catch { set({ usuario: null, verificando: false }) }
  },
  iniciarSesion: async (email, password) => {
    set({ error: null })
    try { const { user } = await api.login(email, password); set({ usuario: user, error: null }) }
    catch (error) { const message = error instanceof Error ? error.message : 'No se pudo iniciar sesión'; set({ error: message }); throw error }
  },
  cerrarSesion: async () => {
    try { await api.logout() }
    finally { set({ usuario: null, error: null }) }
  }
}))

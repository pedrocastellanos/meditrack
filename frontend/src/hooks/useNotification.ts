import { useCallback } from 'react'
import { create } from 'zustand'

export type TipoNotificacion = 'exito' | 'advertencia' | 'error'

export interface Notificacion {
  id: string
  mensaje: string
  tipo: TipoNotificacion
}

interface NotificationState {
  notificaciones: Notificacion[]
  agregar: (mensaje: string, tipo: TipoNotificacion) => string
  eliminar: (id: string) => void
}

const useNotificationStore = create<NotificationState>((set) => ({
  notificaciones: [],
  agregar: (mensaje, tipo) => {
    const id = `notif-${crypto.randomUUID()}`
    set(state => ({ notificaciones: [...state.notificaciones, { id, mensaje, tipo }] }))
    return id
  },
  eliminar: id => set(state => ({ notificaciones: state.notificaciones.filter(n => n.id !== id) }))
}))

export function useNotification() {
  const notificaciones = useNotificationStore(state => state.notificaciones)
  const agregar = useNotificationStore(state => state.agregar)
  const eliminar = useNotificationStore(state => state.eliminar)

  const notificar = useCallback((mensaje: string, tipo: TipoNotificacion) => {
    const id = agregar(mensaje, tipo)
    window.setTimeout(() => eliminar(id), 4000)
  }, [agregar, eliminar])

  return { notificaciones, notificar, eliminar }
}

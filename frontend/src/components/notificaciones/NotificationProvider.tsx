import { useEffect, type PropsWithChildren } from 'react'
import { useNotification } from '@/hooks/useNotification'
import ToastContainer from './ToastContainer'

export default function NotificationProvider({ children }: PropsWithChildren) {
  const { notificaciones, notificar, eliminar } = useNotification()

  useEffect(() => {
    const onForbidden = () => notificar('No tienes permisos para realizar esta acción.', 'advertencia')
    window.addEventListener('meditrack:forbidden', onForbidden)
    return () => window.removeEventListener('meditrack:forbidden', onForbidden)
  }, [notificar])

  return (
    <>
      {children}
      <ToastContainer notificaciones={notificaciones} onEliminar={eliminar} />
    </>
  )
}

import { useCallback, useEffect, useState } from 'react'
import { api } from '@/utils/api'
import { useAuthStore } from '@/store/authStore'

type Session = { id: string; createdAt: string; expiraEn: string; actual: boolean }

export default function Cuenta() {
  const user = useAuthStore(state => state.usuario)
  const verifySession = useAuthStore(state => state.verificarSesion)
  const [sessions, setSessions] = useState<Session[]>([])
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const refresh = useCallback(async () => setSessions(await api.listarSesiones()), [])
  useEffect(() => { void refresh().catch(e => setError(e instanceof Error ? e.message : 'No se pudieron cargar las sesiones')) }, [refresh])

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault(); setMessage(null); setError(null)
    if (newPassword.length < 12) { setError('La contraseña nueva debe tener al menos 12 caracteres'); return }
    try { await api.cambiarContrasena(currentPassword, newPassword); setCurrentPassword(''); setNewPassword(''); setMessage('Contraseña actualizada. Inicia sesión de nuevo.'); await verifySession() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cambiar la contraseña') }
  }
  const revoke = async (session: Session) => {
    try { await api.revocarSesion(session.id); if (session.actual) await verifySession(); else await refresh() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo revocar la sesión') }
  }

  return <div className="grid gap-5 lg:grid-cols-2">
    <form onSubmit={changePassword} className="space-y-4 rounded-xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-800"><h2 className="text-lg font-semibold">Cambiar contraseña</h2><p className="text-sm text-gray-500">{user?.email} · {user?.rol}</p><label className="block text-sm">Contraseña actual<input required type="password" autoComplete="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className="mt-1 w-full rounded border bg-transparent p-2" /></label><label className="block text-sm">Nueva contraseña (mínimo 12 caracteres)<input required minLength={12} type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} className="mt-1 w-full rounded border bg-transparent p-2" /></label>{error && <p role="alert" className="text-sm text-red-600">{error}</p>}{message && <p className="text-sm text-green-700">{message}</p>}<button className="rounded bg-teal-600 px-4 py-2 text-white">Actualizar contraseña</button></form>
    <section className="space-y-3 rounded-xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-800"><h2 className="text-lg font-semibold">Sesiones activas</h2>{sessions.map(session => <div key={session.id} className="flex items-center justify-between gap-2 border-b pb-2 text-sm"><span>{session.actual ? 'Sesión actual' : 'Otra sesión'}<span className="block text-xs text-gray-500">Inicio: {new Date(session.createdAt).toLocaleString('es')} · Expira: {new Date(session.expiraEn).toLocaleString('es')}</span></span><button onClick={() => void revoke(session)} className="text-red-600 underline">Revocar</button></div>)}{sessions.length === 0 && <p className="text-sm text-gray-500">No hay sesiones activas.</p>}</section>
  </div>
}

import { useCallback, useEffect, useState } from 'react'
import { api } from '@/utils/api'
import { useAuthStore } from '@/store/authStore'

type User = { id: string; nombre: string; email: string; rol: string; activo: boolean; sucursalId?: string | null; createdAt: string }

export default function Usuarios() {
  const currentUserId = useAuthStore(state => state.usuario?.id)
  const [users, setUsers] = useState<User[]>([])
  const [branches, setBranches] = useState<{ id: string; nombre: string }[]>([])
  const [backups, setBackups] = useState<{ name: string; size: number }[]>([])
  const [form, setForm] = useState({ nombre: '', email: '', password: '', rol: 'CAJERO' as 'CAJERO' | 'ALMACENERO' | 'ADMIN', sucursalId: '' })
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [backupBusy, setBackupBusy] = useState(false)
  const refresh = useCallback(async () => { const [accounts, stores, files] = await Promise.all([api.listarUsuarios(), api.listarSucursales(), api.listarRespaldos()]); setUsers(accounts); setBranches(stores); setBackups(files) }, [])
  useEffect(() => { void refresh().catch(e => setError(e instanceof Error ? e.message : 'No se pudieron cargar los usuarios')) }, [refresh])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(null); setLoading(true)
    try { await api.crearUsuario({ ...form, sucursalId: form.sucursalId || undefined }); setForm({ nombre: '', email: '', password: '', rol: 'CAJERO', sucursalId: '' }); await refresh() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo crear el usuario') }
    finally { setLoading(false) }
  }
  const toggle = async (user: User) => {
    setError(null)
    try { await api.actualizarUsuario(user.id, { activo: !user.activo }); await refresh() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo actualizar el usuario') }
  }
  const updateRole = async (user: User, rol: 'CAJERO' | 'ALMACENERO' | 'ADMIN') => {
    setError(null)
    try { await api.actualizarUsuario(user.id, { rol }); await refresh() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cambiar el rol') }
  }
  const resetPassword = async (user: User) => {
    if (user.id === currentUserId) { setError('Para cambiar tu propia contraseña, usa Mi cuenta.'); return }
    const password = window.prompt('Nueva contraseña (mínimo 12 caracteres)')
    if (!password || password.length < 12) { if (password) setError('La contraseña debe tener al menos 12 caracteres'); return }
    try { await api.actualizarUsuario(user.id, { password }); setError(null) }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cambiar la contraseña') }
  }
  const backup = async () => {
    setBackupBusy(true); setError(null)
    try {
      const file = await api.crearRespaldo()
      const blob = await api.descargarRespaldo(file.nombre)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a'); link.href = url; link.download = file.nombre; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
      await refresh()
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo crear el respaldo') }
    finally { setBackupBusy(false) }
  }
  const downloadBackup = async (name: string) => {
    try { const blob = await api.descargarRespaldo(name); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000) }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo descargar el respaldo') }
  }

  return <div className="space-y-6">
    <form onSubmit={submit} className="grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-2 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold md:col-span-2">Crear cuenta</h2>
      <input required minLength={2} placeholder="Nombre completo" value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} className="rounded border bg-transparent p-2" />
      <input required type="email" placeholder="Correo electrónico" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="rounded border bg-transparent p-2" />
      <input required minLength={12} type="password" placeholder="Contraseña (mínimo 12 caracteres)" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} className="rounded border bg-transparent p-2" />
      <select value={form.rol} onChange={e => setForm({ ...form, rol: e.target.value as typeof form.rol })} className="rounded border bg-transparent p-2"><option value="CAJERO">Cajero</option><option value="ALMACENERO">Almacenero</option><option value="ADMIN">Administrador</option></select>
      <select value={form.sucursalId} onChange={e => setForm({ ...form, sucursalId: e.target.value })} className="rounded border bg-transparent p-2"><option value="">Sin sucursal asignada</option>{branches.map(branch => <option key={branch.id} value={branch.id}>{branch.nombre}</option>)}</select>
      {error && <p role="alert" className="text-sm text-red-600 md:col-span-2">{error}</p>}
      <button disabled={loading} className="rounded bg-teal-600 px-4 py-2 text-white md:col-span-2">Crear usuario</button>
    </form>
    <section className="overflow-hidden rounded-xl border bg-white dark:border-gray-700 dark:bg-gray-800"><div className="flex items-center justify-between p-5"><h2 className="text-lg font-semibold">Cuentas del sistema</h2><button disabled={backupBusy} onClick={() => void backup()} className="rounded bg-teal-600 px-3 py-2 text-sm text-white">{backupBusy ? 'Respaldando…' : 'Crear y descargar respaldo'}</button></div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-gray-50 dark:bg-gray-700"><tr><th className="p-3">Usuario</th><th className="p-3">Rol</th><th className="p-3">Sucursal</th><th className="p-3">Estado</th><th className="p-3">Acción</th></tr></thead><tbody>{users.map(user => <tr key={user.id} className="border-t dark:border-gray-700"><td className="p-3">{user.nombre}<span className="block text-xs text-gray-500">{user.email}</span></td><td className="p-3"><select aria-label={`Rol para ${user.nombre}`} value={user.rol} onChange={e => void updateRole(user, e.target.value as 'CAJERO' | 'ALMACENERO' | 'ADMIN')} className="rounded border bg-transparent p-1"><option value="CAJERO">Cajero</option><option value="ALMACENERO">Almacenero</option><option value="ADMIN">Administrador</option></select></td><td className="p-3"><select aria-label={`Sucursal para ${user.nombre}`} value={user.sucursalId ?? ''} onChange={e => void api.actualizarUsuario(user.id, { sucursalId: e.target.value || null }).then(refresh).catch(error => setError(error instanceof Error ? error.message : 'No se pudo asignar la sucursal'))} className="rounded border bg-transparent p-1"><option value="">Sin asignar</option>{branches.map(branch => <option key={branch.id} value={branch.id}>{branch.nombre}</option>)}</select></td><td className="p-3">{user.activo ? 'Activa' : 'Desactivada'}</td><td className="space-y-2 p-3"><button onClick={() => void toggle(user)} className="block text-teal-700 underline">{user.activo ? 'Desactivar' : 'Reactivar'}</button><button onClick={() => void resetPassword(user)} className="block text-xs text-gray-600 underline">Cambiar contraseña</button></td></tr>)}</tbody></table></div><div className="border-t p-5 dark:border-gray-700"><h3 className="mb-2 font-semibold">Respaldos recientes (se conservan los 10 más nuevos)</h3>{backups.map(file => <div key={file.name} className="flex justify-between gap-2 py-1 text-xs"><span>{file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB</span><button onClick={() => void downloadBackup(file.name)} className="text-teal-700 underline">Descargar</button></div>)}{backups.length === 0 && <p className="text-sm text-gray-500">Todavía no hay respaldos.</p>}</div></section>
  </div>
}

import { useCallback, useEffect, useState } from 'react'
import { api } from '@/utils/api'

type User = { id: string; nombre: string; email: string; rol: string; activo: boolean; createdAt: string }

export default function Usuarios() {
  const [users, setUsers] = useState<User[]>([])
  const [form, setForm] = useState({ nombre: '', email: '', password: '', rol: 'CAJERO' as 'CAJERO' | 'ALMACENERO' | 'ADMIN' })
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const refresh = useCallback(async () => setUsers(await api.listarUsuarios()), [])
  useEffect(() => { void refresh().catch(e => setError(e instanceof Error ? e.message : 'No se pudieron cargar los usuarios')) }, [refresh])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(null); setLoading(true)
    try { await api.crearUsuario(form); setForm({ nombre: '', email: '', password: '', rol: 'CAJERO' }); await refresh() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo crear el usuario') }
    finally { setLoading(false) }
  }
  const toggle = async (user: User) => {
    setError(null)
    try { await api.actualizarUsuario(user.id, { activo: !user.activo }); await refresh() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo actualizar el usuario') }
  }

  return <div className="space-y-6">
    <form onSubmit={submit} className="grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-2 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold md:col-span-2">Crear cuenta</h2>
      <input required minLength={2} placeholder="Nombre completo" value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} className="rounded border bg-transparent p-2" />
      <input required type="email" placeholder="Correo electrónico" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="rounded border bg-transparent p-2" />
      <input required minLength={12} type="password" placeholder="Contraseña (mínimo 12 caracteres)" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} className="rounded border bg-transparent p-2" />
      <select value={form.rol} onChange={e => setForm({ ...form, rol: e.target.value as typeof form.rol })} className="rounded border bg-transparent p-2"><option value="CAJERO">Cajero</option><option value="ALMACENERO">Almacenero</option><option value="ADMIN">Administrador</option></select>
      {error && <p role="alert" className="text-sm text-red-600 md:col-span-2">{error}</p>}
      <button disabled={loading} className="rounded bg-teal-600 px-4 py-2 text-white md:col-span-2">Crear usuario</button>
    </form>
    <section className="overflow-hidden rounded-xl border bg-white dark:border-gray-700 dark:bg-gray-800"><h2 className="p-5 text-lg font-semibold">Cuentas del sistema</h2><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-gray-50 dark:bg-gray-700"><tr><th className="p-3">Usuario</th><th className="p-3">Rol</th><th className="p-3">Estado</th><th className="p-3">Acción</th></tr></thead><tbody>{users.map(user => <tr key={user.id} className="border-t dark:border-gray-700"><td className="p-3">{user.nombre}<span className="block text-xs text-gray-500">{user.email}</span></td><td className="p-3">{user.rol}</td><td className="p-3">{user.activo ? 'Activa' : 'Desactivada'}</td><td className="p-3"><button onClick={() => void toggle(user)} className="text-teal-700 underline">{user.activo ? 'Desactivar' : 'Reactivar'}</button></td></tr>)}</tbody></table></div></section>
  </div>
}

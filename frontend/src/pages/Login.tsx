import { useState } from 'react'
import { useAuthStore } from '@/store/authStore'

export default function Login() {
  const iniciarSesion = useAuthStore(state => state.iniciarSesion)
  const error = useAuthStore(state => state.error)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [enviando, setEnviando] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setEnviando(true)
    try { await iniciarSesion(email, password) } catch { /* Error mostrado por el store */ }
    finally { setEnviando(false) }
  }

  return <main className="flex min-h-[75vh] items-center justify-center px-4">
    <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-2xl border border-gray-200 bg-white p-8 shadow-lg dark:border-gray-700 dark:bg-gray-800">
      <div><h1 className="text-2xl font-bold text-gray-900 dark:text-white">MediTrack</h1><p className="mt-1 text-sm text-gray-500">Inicia sesión para continuar</p></div>
      <label className="block text-sm font-medium">Correo electrónico<input required type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-600" /></label>
      <label className="block text-sm font-medium">Contraseña<input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-600" /></label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={enviando} className="w-full rounded-lg bg-teal-600 px-4 py-2 font-medium text-white hover:bg-teal-700 disabled:opacity-60">{enviando ? 'Ingresando…' : 'Iniciar sesión'}</button>
    </form>
  </main>
}

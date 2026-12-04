import { useState } from 'react'
import { NavLink } from 'react-router'
import { useThemeStore } from '@/store/themeStore'
import Icon from '@/components/ui/Icon'
import { useAuthStore } from '@/store/authStore'

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)
  const usuario = useAuthStore((s) => s.usuario)
  const cerrarSesion = useAuthStore((s) => s.cerrarSesion)
  const links = [
    ...(usuario?.rol === 'CAJERO' ? [{ to: '/pos', label: 'Punto de venta' }] : usuario?.rol === 'ADMIN' ? [{ to: '/', label: 'Dashboard' }] : []),
    { to: '/inventario', label: 'Inventario' },
    { to: '/alertas', label: 'Alertas' },
    { to: '/ventas', label: 'Ventas' },
    { to: '/cuenta', label: 'Mi cuenta' },
    ...(usuario?.rol !== 'CAJERO' ? [{ to: '/abastecimiento', label: 'Abastecimiento' }] : []),
    ...(usuario?.rol === 'ADMIN' ? [{ to: '/pos', label: 'POS' }, { to: '/reportes', label: 'Reportes' }, { to: '/auditoria', label: 'Auditoría' }, { to: '/usuarios', label: 'Usuarios' }] : [])
  ]

  return (
    <nav aria-label="Navegación principal" className="sticky top-0 z-50 border-b border-gray-100 bg-white/95 shadow-lg shadow-gray-200/50 backdrop-blur-md transition-colors duration-300 dark:border-gray-700 dark:bg-gray-800/95 dark:shadow-black/20">
      <div className="mx-auto max-w-7xl px-3 sm:px-4">
        <div className="flex min-h-16 items-center justify-between gap-2">
          <NavLink to="/" onClick={() => setMenuOpen(false)} className="flex min-w-0 shrink-0 items-center gap-2 text-lg font-bold tracking-tight text-teal-600 dark:text-teal-400 sm:gap-2.5 sm:text-xl">
            <Icon name="pill" className="w-7 h-7" />
            <span>MediTrack</span>
          </NavLink>

          <div className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 xl:flex">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-lg px-2 py-2 text-xs font-medium transition-colors 2xl:px-2.5 2xl:text-sm ${
                    isActive
                      ? 'bg-teal-100 dark:bg-teal-900 text-teal-700 dark:text-teal-300'
                      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                  }`
                }
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </NavLink>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <span className="hidden max-w-40 truncate text-right text-xs text-gray-500 lg:block" title={usuario?.nombre}>
              {usuario?.nombre}<span className="hidden 2xl:inline"> · {usuario?.rol}</span>
            </span>
            <button
              type="button"
              onClick={() => void cerrarSesion()}
              className="rounded-lg px-2 py-2 text-xs text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700 sm:px-2.5"
              aria-label="Cerrar sesión"
            >
              <span className="hidden sm:inline">Salir</span>
              <span className="sm:hidden" aria-hidden="true">↪</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg bg-gray-100 p-2 transition-colors hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600"
              aria-label={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} className="w-5 h-5 text-gray-600 dark:text-gray-300" />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(open => !open)}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700 xl:hidden"
              aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={menuOpen}
              aria-controls="primary-navigation"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-5 w-5">
                {menuOpen ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
              </svg>
            </button>
          </div>
        </div>

        <div
          id="primary-navigation"
          className={`${menuOpen ? 'block' : 'hidden'} max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-gray-100 py-3 dark:border-gray-700 xl:hidden`}
        >
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-4">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `min-w-0 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-teal-100 text-teal-700 dark:bg-teal-900 dark:text-teal-300'
                      : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700'
                  }`
                }
              >
                <span className="block truncate">{link.label}</span>
              </NavLink>
            ))}
          </div>
          <p className="mt-3 truncate px-3 text-xs text-gray-500 lg:hidden">
            {usuario?.nombre} · {usuario?.rol}
          </p>
        </div>
      </div>
    </nav>
  )
}

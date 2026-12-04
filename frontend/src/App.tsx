import { useEffect, useState, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Link, Navigate } from 'react-router'
import { useMedicamentosStore } from '@/store/medicamentosStore'
import { useThemeStore } from '@/store/themeStore'
import { useAuthStore } from '@/store/authStore'
import Navbar from '@/components/layout/Navbar'
import PageContainer from '@/components/layout/PageContainer'
import { api } from '@/utils/api'
import { setCurrencyCode } from '@/utils/formatters'
import NotificationProvider from '@/components/notificaciones/NotificationProvider'

const Dashboard = lazy(() => import('@/pages/Dashboard'))
const Inventario = lazy(() => import('@/pages/Inventario'))
const DetalleMedicamento = lazy(() => import('@/pages/DetalleMedicamento'))
const NuevoMedicamento = lazy(() => import('@/pages/NuevoMedicamento'))
const EditarMedicamento = lazy(() => import('@/pages/EditarMedicamento'))
const Alertas = lazy(() => import('@/pages/Alertas'))
const NotFound = lazy(() => import('@/pages/NotFound'))
const Login = lazy(() => import('@/pages/Login'))
const POS = lazy(() => import('@/pages/POS'))
const Usuarios = lazy(() => import('@/pages/Usuarios'))
const Abastecimiento = lazy(() => import('@/pages/Abastecimiento'))
const Ventas = lazy(() => import('@/pages/Ventas'))
const Reportes = lazy(() => import('@/pages/Reportes'))
const Auditoria = lazy(() => import('@/pages/Auditoria'))
const Cuenta = lazy(() => import('@/pages/Cuenta'))

function LoadingFallback() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="animate-spin rounded-full h-10 w-10 border-4 border-teal-500 border-t-transparent" />
    </div>
  )
}

export default function App() {
  const [currency, setCurrency] = useState('CUP')
  const loadInitialData = useMedicamentosStore((s) => s.loadInitialData)
  const cargando = useMedicamentosStore((s) => s.cargando)
  const error = useMedicamentosStore((s) => s.error)
  const usuario = useAuthStore((s) => s.usuario)
  const verificando = useAuthStore((s) => s.verificando)
  const verificarSesion = useAuthStore((s) => s.verificarSesion)
  const theme = useThemeStore((s) => s.theme)

  useEffect(() => {
    void verificarSesion()
  }, [verificarSesion])

  useEffect(() => {
    const onUnauthorized = () => {
      useAuthStore.setState({ usuario: null, verificando: false })
      useMedicamentosStore.setState({
        medicamentos: [], cargando: false, error: null,
        dashboard: null, dashboardCargando: false, dashboardError: null,
        alertas: null, alertasCargando: false, alertasError: null
      })
    }
    window.addEventListener('meditrack:unauthorized', onUnauthorized)
    return () => window.removeEventListener('meditrack:unauthorized', onUnauthorized)
  }, [])

  useEffect(() => {
    if (usuario) void loadInitialData()
    else useMedicamentosStore.setState({
      medicamentos: [], cargando: false, error: null,
      dashboard: null, dashboardCargando: false, dashboardError: null,
      alertas: null, alertasCargando: false, alertasError: null
    })
  }, [usuario, loadInitialData])

  useEffect(() => {
    if (usuario) void api.posConfig().then(config => { setCurrencyCode(config.moneda); setCurrency(config.moneda) }).catch(() => { setCurrencyCode('CUP'); setCurrency('CUP') })
  }, [usuario])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  return (
    <BrowserRouter>
      <NotificationProvider>
      <div data-currency={currency} className="min-h-screen bg-gradient-to-br from-gray-50 via-teal-50/30 to-white dark:bg-gray-950 dark:from-gray-950 dark:to-gray-900 transition-colors duration-300">
        {verificando ? <LoadingFallback /> : !usuario ? <Suspense fallback={<LoadingFallback />}><Login /></Suspense> : <>
        <Navbar />
        {error && <div role="alert" className="mx-auto mt-4 max-w-7xl px-4 text-sm text-red-700 dark:text-red-300">
          {error} <button onClick={() => void loadInitialData()} className="underline">Reintentar</button>
        </div>}
        {cargando && <LoadingFallback />}
        <Suspense fallback={<LoadingFallback />}>
          <Routes>
            <Route path="/" element={usuario.rol === 'ADMIN' ? <PageContainer title="Panel de Control"><Dashboard /></PageContainer> : <Navigate to={usuario.rol === 'CAJERO' ? '/pos' : '/abastecimiento'} replace />} />
            <Route path="/pos" element={usuario.rol === 'ALMACENERO' ? <Navigate to="/inventario" replace /> : <PageContainer title="Punto de venta"><POS /></PageContainer>} />
            <Route path="/usuarios" element={usuario.rol !== 'ADMIN' ? <Navigate to="/inventario" replace /> : <PageContainer title="Gestión de usuarios"><Usuarios /></PageContainer>} />
            <Route path="/abastecimiento" element={usuario.rol === 'CAJERO' ? <Navigate to="/inventario" replace /> : <PageContainer title="Compras, lotes y sucursales"><Abastecimiento /></PageContainer>} />
            <Route path="/ventas" element={<PageContainer title="Historial de ventas"><Ventas /></PageContainer>} />
            <Route path="/reportes" element={usuario.rol !== 'ADMIN' ? <Navigate to="/inventario" replace /> : <PageContainer title="Reportes de ventas"><Reportes /></PageContainer>} />
            <Route path="/auditoria" element={usuario.rol !== 'ADMIN' ? <Navigate to="/inventario" replace /> : <PageContainer title="Auditoría del sistema"><Auditoria /></PageContainer>} />
            <Route path="/cuenta" element={<PageContainer title="Mi cuenta"><Cuenta /></PageContainer>} />
            <Route path="/inventario" element={
              <PageContainer
                title="Inventario de Medicamentos"
                action={usuario.rol !== 'CAJERO' ? (
                  <Link
                    to="/inventario/nuevo"
                    className="inline-block px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition-colors text-sm font-medium shadow-sm hover:shadow-md"
                  >
                    + Nuevo Medicamento
                  </Link>
                ) : undefined}
              >
                <Inventario />
              </PageContainer>
            } />
            <Route path="/inventario/nuevo" element={usuario.rol === 'CAJERO' ? <Navigate to="/inventario" replace /> : (
              <PageContainer
                title="Registrar Medicamento"
                action={
                  <Link to="/inventario" className="text-sm text-teal-600 dark:text-teal-400 hover:underline font-medium">
                    ← Volver
                  </Link>
                }
              >
                <NuevoMedicamento />
              </PageContainer>
            )} />
            <Route path="/inventario/:id" element={<DetalleMedicamentoWrapper />} />
            <Route path="/inventario/:id/editar" element={usuario.rol === 'CAJERO' ? <Navigate to="/inventario" replace /> : (
              <PageContainer
                title="Editar Medicamento"
                action={
                  <Link to="/inventario" className="text-sm text-teal-600 dark:text-teal-400 hover:underline font-medium">
                    ← Volver
                  </Link>
                }
              >
                <EditarMedicamento />
              </PageContainer>
            )} />
            <Route path="/alertas" element={<PageContainer title="Alertas y Notificaciones"><Alertas /></PageContainer>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        </>}
      </div>
      </NotificationProvider>
    </BrowserRouter>
  )
}

function DetalleMedicamentoWrapper() {
  return (
    <PageContainer title="">
      <DetalleMedicamento />
    </PageContainer>
  )
}

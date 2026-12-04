import { useState, useCallback, useEffect } from 'react'
import { useMedicamentosStore } from '@/store/medicamentosStore'
import { useFilter } from '@/hooks/useFilter'
import { useNotification } from '@/hooks/useNotification'
import { CATEGORIAS } from '@/data/constants'
import MedicamentoCard from '@/components/medicamentos/MedicamentoCard'
import EmptyState from '@/components/ui/EmptyState'
import Modal from '@/components/ui/Modal'
import Icon from '@/components/ui/Icon'
import type { SortField } from '@/data/types'
import { escaparCSV } from '@/utils/escaparCsV'
import { useAuthStore } from '@/store/authStore'
import { useNavigate } from 'react-router'
import { getCurrencyCode } from '@/utils/formatters'

const PAGE_SIZE = 24

export default function Inventario() {
  const navigate = useNavigate()
  const medicamentos = useMedicamentosStore((s) => s.medicamentos)
  const eliminarMedicamento = useMedicamentosStore((s) => s.eliminarMedicamento)
  const rol = useAuthStore((s) => s.usuario?.rol)
  const {
    filtros, setFilter, limpiarFiltros, resultados,
    precioMinInput, precioMaxInput, cambiarPrecioMin, cambiarPrecioMax,
    precioMinInvalido, precioMaxInvalido, rangoPrecioInvalido
  } = useFilter(medicamentos)
  const { notificar } = useNotification()
  const [eliminarId, setEliminarId] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const pageCount = Math.max(1, Math.ceil(resultados.length / PAGE_SIZE))
  const pageResults = resultados.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  useEffect(() => { setPage(0) }, [filtros])
  useEffect(() => { setPage(current => Math.min(current, pageCount - 1)) }, [pageCount])

  const hayFiltrosActivos = filtros.texto !== '' || filtros.categoria !== '' || filtros.estadoStock !== '' ||
    filtros.estadoVencimiento !== '' || filtros.requiereReceta !== '' ||
    filtros.precioMin > 0 || filtros.precioMax < Infinity

  // useCallback: estabiliza la referencia de la función pasada a MedicamentoCard,
  // previniendo re-renderizados innecesarios en cada tarjeta del grid al no depender de estado volátil
  const handleDelete = useCallback((id: string) => {
    setEliminarId(id)
  }, [])

  // useCallback: la dependencia eliminarId cambia al abrir/cerrar el modal;
  // estabilizar esta función evita que el Modal se re-renderice en cada cambio de filtros o resultados
  const confirmarEliminar = useCallback(async () => {
    if (eliminarId) {
      try {
        await eliminarMedicamento(eliminarId)
      } catch (error) {
        notificar(error instanceof Error ? error.message : 'No se pudo eliminar el medicamento', 'error')
        return
      }
       notificar('Medicamento archivado correctamente', 'exito')
      setEliminarId(null)
    }
  }, [eliminarId, eliminarMedicamento, notificar])

  const handleLimpiarFiltros = useCallback(() => {
    limpiarFiltros()
  }, [limpiarFiltros])

  const handleSortChange = (value: string) => {
    const [field, direction] = value.split(':') as [SortField, 'asc' | 'desc']
    setFilter('sortField', field)
    setFilter('sortDirection', direction)
  }

  // useCallback: estabiliza la función exportCSV que se pasa como handler del botón.
  // Depende de resultados (que ya usa useMemo internamente), evitando recreaciones en renders sin cambios
  const exportCSV = useCallback(() => {
    const headers = ['Nombre', 'Principio Activo', 'Categoría', 'Presentación', 'Laboratorio',
      'Precio Compra', 'Precio Venta', 'Stock', 'Stock Mínimo', 'Vencimiento', 'Lote', 'Receta', 'Ubicación']

    const rows = resultados.map((m) => [
      escaparCSV(m.nombre), escaparCSV(m.principioActivo), escaparCSV(m.categoria), escaparCSV(m.presentacion), escaparCSV(m.laboratorio),
      escaparCSV(m.precioCompra ?? ''), escaparCSV(m.precioVenta), escaparCSV(m.stock), escaparCSV(m.stockMinimo),
      escaparCSV(m.fechaVencimiento), escaparCSV(m.lote), escaparCSV(m.requiereReceta ? 'Sí' : 'No'), escaparCSV(m.ubicacion)
    ])

    // Crear CSV con separador punto y coma para Excel (evita conflictos con comas)
    const csvRows = [headers.join(';'), ...rows.map(r => r.join(';'))]
    const csvContent = csvRows.join('\n')

    // Agregar BOM explícitamente
    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' })

    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `meditrack-inventario-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
    notificar('Reporte CSV descargado', 'exito')
  }, [resultados, notificar])

  return (
    <>

      <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm border border-gray-200 dark:border-gray-700 mb-6">
        <div className="flex flex-col md:flex-row gap-3 mb-3">
          <div className="relative flex-1">
            <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              aria-label="Buscar medicamentos"
              type="text"
              placeholder="Buscar por nombre, principio activo o laboratorio..."
              value={filtros.texto}
              onChange={(e) => setFilter('texto', e.target.value)}
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-shadow"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Filtrar por categoría" value={filtros.categoria} onChange={(e) => setFilter('categoria', e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 transition-shadow">
            <option value="">Todas las categorías</option>
            {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select aria-label="Filtrar por estado del stock" value={filtros.estadoStock} onChange={(e) => setFilter('estadoStock', e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 transition-shadow">
            <option value="">Todo stock</option>
            <option value="normal">Stock normal</option>
            <option value="bajo">Stock bajo</option>
            <option value="agotado">Agotado</option>
          </select>
          <select aria-label="Filtrar por vencimiento" value={filtros.estadoVencimiento} onChange={(e) => setFilter('estadoVencimiento', e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 transition-shadow">
            <option value="">Todo vencimiento</option>
            <option value="vigente">Vigente</option>
            <option value="próximo a vencer">Próximo a vencer</option>
            <option value="vencido">Vencido</option>
          </select>
          <select aria-label="Filtrar por requisito de receta" value={filtros.requiereReceta} onChange={(e) => setFilter('requiereReceta', e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 transition-shadow">
            <option value="">Receta: Todos</option>
            <option value="true">Con receta</option>
            <option value="false">Sin receta</option>
          </select>
          <div className="flex items-center gap-1" aria-label={`Rango de precio en ${getCurrencyCode()}`}>
             <span className="text-xs text-gray-500">{getCurrencyCode()}</span>
             <span className="sr-only">Precio mínimo</span>
            <input
              type="text"
               aria-label="Precio mínimo"
               inputMode="decimal"
              placeholder="Mín"
              value={precioMinInput}
               onChange={(e) => cambiarPrecioMin(e.target.value)}
               aria-invalid={precioMinInvalido || rangoPrecioInvalido}
               className={`w-24 px-2 py-2 rounded-lg border ${precioMinInvalido || rangoPrecioInvalido ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'} bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500`}
            />
          </div>
          <div className="flex items-center gap-1">
             <span className="sr-only">Precio máximo</span>
            <input
              type="text"
               aria-label="Precio máximo"
               inputMode="decimal"
              placeholder="Máx"
              value={precioMaxInput}
               onChange={(e) => cambiarPrecioMax(e.target.value)}
               aria-invalid={precioMaxInvalido || rangoPrecioInvalido}
               className={`w-24 px-2 py-2 rounded-lg border ${precioMaxInvalido || rangoPrecioInvalido ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'} bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500`}
            />
          </div>
          {(precioMinInvalido || precioMaxInvalido || rangoPrecioInvalido) && <p role="alert" className="w-full text-xs text-red-600">{rangoPrecioInvalido ? 'El precio mínimo no puede superar al máximo.' : 'Escribe un precio válido, por ejemplo 12,50.'}</p>}
          {hayFiltrosActivos && (
            <button onClick={handleLimpiarFiltros}
              className="px-3 py-1.5 rounded-lg bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-200 text-xs hover:bg-gray-300 dark:hover:bg-gray-500 transition-colors">
              Limpiar Filtros
            </button>
          )}
          <button onClick={exportCSV}
            className="px-3 py-2 rounded-lg bg-teal-600 text-white text-xs hover:bg-teal-700 transition-colors shadow-sm hover:shadow-md ml-auto">
            Exportar CSV
          </button>
        </div>
      </div>

      <div className="mb-4 flex items-center justify-end gap-2">
        <label htmlFor="inventory-sort" className="text-sm text-gray-600 dark:text-gray-300">Ordenar por</label>
        <select id="inventory-sort" aria-label="Ordenar inventario" value={`${filtros.sortField}:${filtros.sortDirection}`} onChange={event => handleSortChange(event.target.value)} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white">
          <option value="nombre:asc">Nombre (A–Z)</option>
          <option value="nombre:desc">Nombre (Z–A)</option>
          <option value="precioVenta:asc">Precio (menor a mayor)</option>
          <option value="precioVenta:desc">Precio (mayor a menor)</option>
          <option value="stock:asc">Stock (menor a mayor)</option>
          <option value="stock:desc">Stock (mayor a menor)</option>
          <option value="fechaVencimiento:asc">Vencimiento (más próximo)</option>
          <option value="fechaVencimiento:desc">Vencimiento (más lejano)</option>
          <option value="fechaRegistro:desc">Registro (más reciente)</option>
          <option value="fechaRegistro:asc">Registro (más antiguo)</option>
        </select>
      </div>

      <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
        {resultados.length} de {medicamentos.length} medicamentos encontrados
      </p>

      {resultados.length === 0 ? (
        <EmptyState
          mensaje="No se encontraron medicamentos con los filtros aplicados"
          accion={hayFiltrosActivos ? 'Limpiar filtros' : 'Ir a registrar'}
          onAccion={hayFiltrosActivos ? handleLimpiarFiltros : () => navigate('/inventario/nuevo')}
          icono={hayFiltrosActivos ? 'search' : 'empty-box'}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {pageResults.map((m) => (
            <MedicamentoCard key={m.id} medicamento={m} onDelete={rol === 'ADMIN' ? handleDelete : undefined} />
          ))}
        </div>
      )}
      {resultados.length > PAGE_SIZE && <nav aria-label="Paginación del inventario" className="mt-6 flex items-center justify-center gap-3">
        <button type="button" onClick={() => setPage(current => Math.max(0, current - 1))} disabled={page === 0} className="rounded border px-3 py-2 text-sm disabled:opacity-50">Anterior</button>
        <span aria-live="polite" className="text-sm text-gray-600 dark:text-gray-300">Página {page + 1} de {pageCount}</span>
        <button type="button" onClick={() => setPage(current => Math.min(pageCount - 1, current + 1))} disabled={page >= pageCount - 1} className="rounded border px-3 py-2 text-sm disabled:opacity-50">Siguiente</button>
      </nav>}

      <Modal
        open={!!eliminarId}
        onClose={() => setEliminarId(null)}
        title="Confirmar Eliminación"
      >
        <p className="text-gray-600 dark:text-gray-300 mb-4">
          ¿Estás seguro de archivar este medicamento? Se conservarán sus movimientos y registros de auditoría.
        </p>
        <div className="flex justify-end gap-3">
          <button onClick={() => setEliminarId(null)}
            className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors">
            Cancelar
          </button>
          <button onClick={confirmarEliminar}
            className="px-4 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors">
            Archivar
          </button>
        </div>
      </Modal>
    </>
  )
}

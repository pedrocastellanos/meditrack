import { useMemo, useReducer, useCallback, useState } from 'react'
import type { Medicamento, SortField, SortDirection } from '@/data/types'

interface FilterState {
  texto: string
  categoria: string
  estadoStock: string
  estadoVencimiento: string
  requiereReceta: string
  precioMin: number
  precioMax: number
  sortField: SortField
  sortDirection: SortDirection
}

const initialFilterState: FilterState = {
  texto: '',
  categoria: '',
  estadoStock: '',
  estadoVencimiento: '',
  requiereReceta: '',
  precioMin: 0,
  precioMax: Infinity,
  sortField: 'nombre',
  sortDirection: 'asc'
}

const parsePrecio = (raw: string): number | null => {
  if (!raw.trim()) return null
  const parsed = Number(raw.replace(/,/g, '.'))
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

type FilterAction =
  | { type: 'SET_FILTER'; key: keyof FilterState; value: FilterState[keyof FilterState] }
  | { type: 'CLEAR' }

function filterReducer(state: FilterState, action: FilterAction): FilterState {
  switch (action.type) {
    case 'SET_FILTER':
      return { ...state, [action.key]: action.value }
    case 'CLEAR':
      return initialFilterState
    default:
      return state
  }
}

export function useFilter(medicamentos: Medicamento[]) {
  const [filtros, dispatch] = useReducer(filterReducer, initialFilterState)
  const [precioMinInput, setPrecioMinInputState] = useState('')
  const [precioMaxInput, setPrecioMaxInputState] = useState('')

  const setFilter = useCallback(<K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    dispatch({ type: 'SET_FILTER', key, value })
  }, [])

  const limpiarFiltros = useCallback(() => {
    dispatch({ type: 'CLEAR' })
    setPrecioMinInputState('')
    setPrecioMaxInputState('')
  }, [])

  const cambiarPrecioMin = useCallback((raw: string) => {
    setPrecioMinInputState(raw)
    const parsed = parsePrecio(raw)
    setFilter('precioMin', raw.trim() === '' ? 0 : parsed ?? 0)
  }, [setFilter])
  const cambiarPrecioMax = useCallback((raw: string) => {
    setPrecioMaxInputState(raw)
    const parsed = parsePrecio(raw)
    setFilter('precioMax', raw.trim() === '' ? Infinity : parsed ?? Infinity)
  }, [setFilter])
  const precioMinInvalido = precioMinInput !== '' && parsePrecio(precioMinInput) === null
  const precioMaxInvalido = precioMaxInput !== '' && parsePrecio(precioMaxInput) === null
  const rangoPrecioInvalido = !precioMinInvalido && !precioMaxInvalido && filtros.precioMin > filtros.precioMax

  // useMemo: el filtrado y ordenamiento son operaciones O(n log n). Se memoiza
  // contra [medicamentos, filtros] para solo re-ejecutar cuando los datos o criterios cambian.
  const resultados = useMemo(() => {
    let items = [...medicamentos]

    if (filtros.texto) {
      const t = filtros.texto.toLowerCase().trim()
      items = items.filter((m) =>
        m.nombre.toLowerCase().includes(t) ||
        m.principioActivo.toLowerCase().includes(t) ||
        m.laboratorio.toLowerCase().includes(t) ||
        (m.codigoBarras ?? '').toLowerCase().includes(t)
      )
    }

    if (filtros.categoria) {
      items = items.filter((m) => m.categoria === filtros.categoria)
    }

    if (filtros.estadoStock) {
      items = items.filter((m) => m.estadoStock === filtros.estadoStock)
    }

    if (filtros.estadoVencimiento) {
      items = items.filter((m) => m.estadoVencimiento === filtros.estadoVencimiento)
    }

    if (filtros.requiereReceta) {
      items = items.filter((m) => m.requiereReceta === (filtros.requiereReceta === 'true'))
    }

    if (filtros.precioMin > 0) {
      items = items.filter((m) => m.precioVenta >= filtros.precioMin)
    }

    if (filtros.precioMax < Infinity) {
      items = items.filter((m) => m.precioVenta <= filtros.precioMax)
    }

    items.sort((a, b) => {
      let cmp = 0
      const field = filtros.sortField
      if (field === 'nombre') cmp = a.nombre.localeCompare(b.nombre)
      else if (field === 'precioVenta') cmp = a.precioVenta - b.precioVenta
      else if (field === 'stock') cmp = a.stock - b.stock
      else if (field === 'fechaVencimiento') cmp = new Date(a.fechaVencimiento).getTime() - new Date(b.fechaVencimiento).getTime()
      else if (field === 'fechaRegistro') cmp = new Date(a.fechaRegistro).getTime() - new Date(b.fechaRegistro).getTime()
      return filtros.sortDirection === 'asc' ? cmp : -cmp
    })

    return items
  }, [medicamentos, filtros])

  return {
    filtros, setFilter, limpiarFiltros, resultados,
    precioMinInput, precioMaxInput, cambiarPrecioMin, cambiarPrecioMax,
    precioMinInvalido, precioMaxInvalido, rangoPrecioInvalido
  }
}

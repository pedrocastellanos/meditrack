import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import MedicamentoForm from '@/components/medicamentos/MedicamentoForm'
import FormMovimiento from '@/components/movimientos/FormMovimiento'
import Inventario from '@/pages/Inventario'
import Dashboard from '@/pages/Dashboard'
import Alertas from '@/pages/Alertas'
import { useMedicamentosStore } from '@/store/medicamentosStore'
import { useAuthStore } from '@/store/authStore'
import type { Medicamento } from '@/data/types'

const apiMocks = vi.hoisted(() => ({
  listarMedicamentos: vi.fn(),
  crearMedicamento: vi.fn(),
  actualizarMedicamento: vi.fn(),
  eliminarMedicamento: vi.fn(),
  registrarMovimiento: vi.fn(),
  obtenerMedicamento: vi.fn(),
  obtenerDashboard: vi.fn(),
  obtenerAlertas: vi.fn(),
  listarLotes: vi.fn()
}))

vi.mock('@/utils/api', () => ({
  api: apiMocks,
  ApiError: class ApiError extends Error {
    details: { path: (string | number)[]; message: string }[] = []
  }
}))

const medicine: Medicamento = {
  id: 'med-ui',
  nombre: 'Paracetamol',
  principioActivo: 'Paracetamol',
  categoria: 'Analgésicos',
  presentacion: 'Tabletas',
  laboratorio: 'Lab',
  precioCompra: 100,
  precioVenta: 150,
  stock: 10,
  stockMinimo: 3,
  fechaVencimiento: '2099-01-01',
  lote: 'LOT-UI-1',
  requiereReceta: false,
  ubicacion: 'A1',
  notas: '',
  fechaRegistro: '2026-01-01',
  historialMovimientos: [],
  estadoStock: 'normal',
  estadoVencimiento: 'vigente',
  diasParaVencer: 1000
}

const dashboard = {
  totalMedicamentos: 1, totalUnidades: 10, valorCompra: 1000, valorVenta: 1500,
  stockBajo: 0, agotados: 0, vencidos: 0, proximosVencer: 0,
  conteoCategorias: [['Analgésicos', 1]] as [string, number][],
  categoriaMasPoblada: 'Analgésicos', categoriaMayorValor: 'Analgésicos',
  porcentajeReceta: 0, margenPromedio: 50,
  mayorMargen: { nombre: 'Paracetamol', margen: 50, margenPorcentaje: 50 },
  menorMargen: { nombre: 'Paracetamol', margen: 50, margenPorcentaje: 50 },
  inventarioRiesgo: 0
}

beforeEach(() => {
  vi.clearAllMocks()
  apiMocks.listarLotes.mockResolvedValue([])
  useAuthStore.setState({ usuario: { id: 'admin', nombre: 'Admin', email: 'admin@test.invalid', rol: 'ADMIN' }, verificando: false, error: null })
  useMedicamentosStore.setState({
    medicamentos: [], cargando: false, error: null,
    dashboard: null, dashboardCargando: false, dashboardError: null,
    alertas: null, alertasCargando: false, alertasError: null
  })
})

function fillMedicineForm({ precioVenta = '20' }: { precioVenta?: string } = {}) {
  const futureDate = new Date()
  futureDate.setDate(futureDate.getDate() + 30)
  const futureDateString = `${futureDate.getFullYear()}-${String(futureDate.getMonth() + 1).padStart(2, '0')}-${String(futureDate.getDate()).padStart(2, '0')}`
  const values: [string, string][] = [
    ['placeholder:Nombre comercial', 'Nuevo medicamento'],
    ['label:Principio Activo', 'Principio activo'],
    ['placeholder:Nombre del laboratorio', 'Laboratorio test'],
    ['label:Precio de Compra (CUP)', '10'],
    ['label:Precio de Venta (CUP)', precioVenta],
    ['label:Stock inicial', '4'],
    ['label:Stock Mínimo', '2'],
    ['placeholder:Ej. LOT-2024-001', 'LOT-TEST-001'],
    ['label:Fecha de Vencimiento', futureDateString]
  ]
  for (const [label, value] of values) {
    const element = label.startsWith('placeholder:')
      ? screen.getByPlaceholderText(label.slice('placeholder:'.length))
      : screen.getByLabelText(label.slice('label:'.length))
    fireEvent.change(element, { target: { value } })
  }
  fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'Analgésicos' } })
  fireEvent.change(screen.getByLabelText('Presentación'), { target: { value: 'Tabletas' } })
}

describe('MedicamentoForm', () => {
  it('valida el precio de venta antes de enviar', async () => {
    render(<MedicamentoForm />)
    fillMedicineForm({ precioVenta: '9' })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar Medicamento' }))

    expect(await screen.findByText('El precio de venta debe ser mayor al de compra')).toBeTruthy()
    expect(apiMocks.crearMedicamento).not.toHaveBeenCalled()
  })

  it('envía los datos válidos al store', async () => {
    apiMocks.crearMedicamento.mockResolvedValue(medicine)
    render(<MedicamentoForm />)
    fillMedicineForm()
    fireEvent.click(screen.getByRole('button', { name: 'Registrar Medicamento' }))

    await waitFor(() => expect(apiMocks.crearMedicamento).toHaveBeenCalledOnce())
    expect(apiMocks.crearMedicamento).toHaveBeenCalledWith(expect.objectContaining({
      nombre: 'Nuevo medicamento',
      categoria: 'Analgésicos',
      precioCompra: 10,
      precioVenta: 20,
      stock: 4
    }))
  })
})

describe('FormMovimiento', () => {
  it('bloquea una cantidad inválida y registra una entrada válida', async () => {
    apiMocks.registrarMovimiento.mockResolvedValue({
      id: 'mov-ui', tipo: 'entrada', cantidad: 2, motivo: 'Compra a proveedor',
      fecha: '2026-01-01T10:00:00.000Z', stockResultante: 12
    })
    useMedicamentosStore.setState({ medicamentos: [medicine] })
    render(<FormMovimiento medicamentoId={medicine.id} stockActual={medicine.stock} />)

    fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar Entrada' }))
    expect(apiMocks.registrarMovimiento).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar Entrada' }))
    await waitFor(() => expect(apiMocks.registrarMovimiento).toHaveBeenCalledWith(medicine.id, 'entrada', 2, 'Compra a proveedor'))
  })
})

describe('Inventario y páginas de reportes', () => {
  it('filtra el inventario y exporta el resultado visible a CSV', async () => {
    useMedicamentosStore.setState({ medicamentos: [medicine, { ...medicine, id: 'med-other', nombre: 'Ibuprofeno', principioActivo: 'Ibuprofeno' }] })
    const createObjectURL = vi.fn(() => 'blob:test')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    render(<MemoryRouter><Inventario /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Buscar medicamentos'), { target: { value: 'paracetamol' } })
    expect(screen.getAllByText('Paracetamol').length).toBeGreaterThan(0)
    expect(screen.queryByText('Ibuprofeno')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }))

    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
    expect(revokeObjectURL).toHaveBeenCalledOnce()
    click.mockRestore()
    vi.unstubAllGlobals()
  })

  it('renderiza Dashboard y Alertas con los datos compartidos', () => {
    useMedicamentosStore.setState({
      dashboard, dashboardCargando: false, dashboardError: null,
      alertas: { stockBajo: [medicine], agotados: [], vencidos: [], proximosVencer: [] },
      alertasCargando: false, alertasError: null
    })

    const { unmount } = render(<MemoryRouter><Dashboard /></MemoryRouter>)
    expect(screen.getByText('Total Medicamentos')).toBeTruthy()
    unmount()
    render(<MemoryRouter><Alertas /></MemoryRouter>)
    expect(screen.getByText('Stock Bajo')).toBeTruthy()
    expect(screen.getByText('Paracetamol')).toBeTruthy()
  })
})

import { useForm } from '@/hooks/useForm'
import { z } from 'zod'
import type { Medicamento, MedicamentoFormData } from '@/data/types'
import { CATEGORIAS, PRESENTACIONES } from '@/data/constants'
import { useMedicamentosStore } from '@/store/medicamentosStore'
import { useNotification } from '@/hooks/useNotification'
import ToastContainer from '@/components/notificaciones/ToastContainer'
import { useAuthStore } from '@/store/authStore'

const formSchema = z.object({
  nombre: z.string().min(3, 'Mínimo 3 caracteres'),
  principioActivo: z.string().min(1, 'Campo requerido'),
  categoria: z.string().min(1, 'Seleccione una categoría'),
  presentacion: z.string().min(1, 'Seleccione una presentación'),
  laboratorio: z.string().min(1, 'Campo requerido'),
  precioCompra: z.number().min(0, 'No puede ser negativo'),
  precioVenta: z.number().min(0, 'No puede ser negativo'),
  stock: z.number().min(0, 'No puede ser negativo'),
  stockMinimo: z.number().min(0, 'No puede ser negativo'),
  fechaVencimiento: z.string().min(1, 'Campo requerido'),
  lote: z.string().min(4, 'Mínimo 4 caracteres'),
  requiereReceta: z.boolean(),
  ubicacion: z.string().optional(),
  notas: z.string().optional(),
  codigoBarras: z.string().optional()
})

type MedicamentoFormValues = z.infer<typeof formSchema>

const getSchema = (medicamentos: Medicamento[], excludeId?: string) =>
  formSchema.refine(
    (data) => data.precioVenta === 0 || data.precioCompra === 0 || data.precioVenta > data.precioCompra,
    { message: 'El precio de venta debe ser mayor al de compra', path: ['precioVenta'] }
  ).refine(
    (data) => new Date(data.fechaVencimiento) > new Date(),
    { message: 'Debe ser una fecha futura', path: ['fechaVencimiento'] }
  ).refine(
    (val) => {
      const nombreLower = val.nombre.toLowerCase().trim()
      return !medicamentos.some(
        (m) => m.nombre.toLowerCase().trim() === nombreLower && m.id !== excludeId
      )
    },
    { message: 'Este nombre ya está registrado', path: ['nombre'] }
  )

interface Props {
  medicamento?: Medicamento
  onSubmitSuccess?: () => void
}

export default function MedicamentoForm({ medicamento, onSubmitSuccess }: Props) {
  const medicamentos = useMedicamentosStore((s) => s.medicamentos)
  const usuario = useAuthStore((s) => s.usuario)
  const agregarMedicamento = useMedicamentosStore((s) => s.agregarMedicamento)
  const actualizarMedicamento = useMedicamentosStore((s) => s.actualizarMedicamento)
  const { notificaciones, notificar, eliminar } = useNotification()

  const defaultValues: MedicamentoFormValues = medicamento ? {
    nombre: medicamento.nombre,
    principioActivo: medicamento.principioActivo,
    categoria: medicamento.categoria,
    presentacion: medicamento.presentacion,
    laboratorio: medicamento.laboratorio,
    precioCompra: medicamento.precioCompra ?? 0,
    precioVenta: medicamento.precioVenta ?? 0,
    stock: medicamento.stock,
    stockMinimo: medicamento.stockMinimo,
    fechaVencimiento: medicamento.fechaVencimiento,
    lote: medicamento.lote,
    requiereReceta: medicamento.requiereReceta,
    ubicacion: medicamento.ubicacion,
    notas: medicamento.notas,
    codigoBarras: medicamento.codigoBarras ?? ''
  } : {
    nombre: '',
    principioActivo: '',
    categoria: '',
    presentacion: '',
    laboratorio: '',
    precioCompra: 0,
    precioVenta: 0,
    stock: 0,
    stockMinimo: usuario?.rol === 'ADMIN' ? 5 : 0,
    fechaVencimiento: '',
    lote: '',
    requiereReceta: false,
    ubicacion: '',
    notas: '',
    codigoBarras: ''
  }

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isValid }
  } = useForm(
    getSchema(medicamentos, medicamento?.id),
    defaultValues
  )

  const stockValue = watch('stock')

  const onSubmit = async (data: MedicamentoFormValues) => {
    const formData: MedicamentoFormData = {
      ...data,
      ubicacion: data.ubicacion || '',
      notas: data.notas || ''
    }
    try {
      if (medicamento) {
        const updateData: Partial<MedicamentoFormData> = { ...formData }
        delete updateData.stock
        if (usuario?.rol !== 'ADMIN') { delete updateData.precioCompra; delete updateData.precioVenta }
        await actualizarMedicamento(medicamento.id, updateData)
        notificar('Medicamento actualizado correctamente', 'exito')
      } else {
        await agregarMedicamento(formData)
        notificar('Medicamento registrado correctamente', 'exito')
        reset()
      }
      onSubmitSuccess?.()
    } catch (error) {
      notificar(error instanceof Error ? error.message : 'No se pudo guardar el medicamento', 'error')
    }
  }

  const inputClass = (hasError: boolean) =>
    `w-full px-3 py-2 rounded-lg border text-sm transition-colors ${
      hasError
        ? 'border-red-500 focus:ring-red-500'
        : 'border-gray-300 dark:border-gray-600 focus:ring-teal-500'
    } bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2`

  return (
    <>
      <ToastContainer notificaciones={notificaciones} onEliminar={eliminar} />
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 max-w-3xl">
        <section className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm border border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Información General</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nombre</label>
              <input {...register('nombre')} className={inputClass(!!errors.nombre)} placeholder="Nombre comercial" />
              {errors.nombre && <p className="text-red-500 text-xs mt-1">{errors.nombre.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Principio Activo</label>
              <input {...register('principioActivo')} className={inputClass(!!errors.principioActivo)} placeholder="Ej. Paracetamol" />
              {errors.principioActivo && <p className="text-red-500 text-xs mt-1">{errors.principioActivo.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Categoría</label>
              <select {...register('categoria')} className={inputClass(!!errors.categoria)}>
                <option value="">Seleccionar...</option>
                {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              {errors.categoria && <p className="text-red-500 text-xs mt-1">{errors.categoria.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Presentación</label>
              <select {...register('presentacion')} className={inputClass(!!errors.presentacion)}>
                <option value="">Seleccionar...</option>
                {PRESENTACIONES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              {errors.presentacion && <p className="text-red-500 text-xs mt-1">{errors.presentacion.message}</p>}
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Laboratorio</label>
              <input {...register('laboratorio')} className={inputClass(!!errors.laboratorio)} placeholder="Nombre del laboratorio" />
              {errors.laboratorio && <p className="text-red-500 text-xs mt-1">{errors.laboratorio.message}</p>}
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm border border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Información Comercial</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Precio de Compra ($)</label>
              {usuario?.rol === 'ADMIN' ? <input type="number" step="any" {...register('precioCompra', { valueAsNumber: true })} className={inputClass(!!errors.precioCompra)} /> : <p className="rounded border p-2 text-sm text-gray-500">Solo administrador</p>}
              {errors.precioCompra && <p className="text-red-500 text-xs mt-1">{errors.precioCompra.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Precio de Venta ($)</label>
              {usuario?.rol === 'ADMIN' ? <input type="number" step="any" {...register('precioVenta', { valueAsNumber: true })} className={inputClass(!!errors.precioVenta)} /> : medicamento ? <p className="rounded border p-2 text-sm">{medicamento.precioVenta}</p> : <p className="rounded border p-2 text-sm text-gray-500">Lo configurará un administrador</p>}
              {errors.precioVenta && <p className="text-red-500 text-xs mt-1">{errors.precioVenta.message}</p>}
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ubicación Física</label>
              <input {...register('ubicacion')} className={inputClass(false)} placeholder="Ej. Estante A1, Gaveta B2" />
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm border border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Información de Inventario</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Stock Inicial</label>
              <input type="number" readOnly={!!medicamento || usuario?.rol !== 'ADMIN'} {...register('stock', { valueAsNumber: true })} className={inputClass(!!errors.stock)} />
              {usuario?.rol !== 'ADMIN' && <p className="mt-1 text-xs text-gray-400">El stock se registra al recibir una compra.</p>}
              {errors.stock && <p className="text-red-500 text-xs mt-1">{errors.stock.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Stock Mínimo</label>
              <input type="number" {...register('stockMinimo', { valueAsNumber: true })} className={inputClass(!!errors.stockMinimo)} />
              <p className="text-xs text-gray-400 mt-1">Sugerido: 5. Máximo: {stockValue || 0}</p>
              {errors.stockMinimo && <p className="text-red-500 text-xs mt-1">{errors.stockMinimo.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Lote</label>
              <input {...register('lote')} className={inputClass(!!errors.lote)} placeholder="Ej. LOT-2024-001" />
              {errors.lote && <p className="text-red-500 text-xs mt-1">{errors.lote.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Código de barras (opcional)</label>
              <input {...register('codigoBarras')} className={inputClass(!!errors.codigoBarras)} placeholder="EAN/UPC" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Fecha de Vencimiento</label>
              <input type="date" {...register('fechaVencimiento')} className={inputClass(!!errors.fechaVencimiento)} />
              {errors.fechaVencimiento && <p className="text-red-500 text-xs mt-1">{errors.fechaVencimiento.message}</p>}
            </div>
            <div className="flex items-center gap-2 pt-6">
              <input type="checkbox" id="requiereReceta" {...register('requiereReceta')} className="w-4 h-4 rounded border-gray-300 text-teal-600" />
              <label htmlFor="requiereReceta" className="text-sm text-gray-700 dark:text-gray-300">Requiere receta médica</label>
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm border border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Notas Adicionales</h2>
          <textarea
            {...register('notas')}
            rows={3}
            className={inputClass(false)}
            placeholder="Contraindicaciones, observaciones..."
          />
        </section>

        <div className="flex justify-end gap-3">
          <button
            type="submit"
            disabled={!isValid}
            className="px-6 py-2.5 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium shadow-sm hover:shadow-md"
          >
            {medicamento ? 'Actualizar Medicamento' : 'Registrar Medicamento'}
          </button>
        </div>
      </form>
    </>
  )
}

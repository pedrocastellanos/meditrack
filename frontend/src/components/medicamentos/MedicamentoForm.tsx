import { useForm } from '@/hooks/useForm'
import { z } from 'zod'
import type { Medicamento, MedicamentoFormData } from '@/data/types'
import { CATEGORIAS, PRESENTACIONES } from '@/data/constants'
import { useMedicamentosStore } from '@/store/medicamentosStore'
import { useNotification } from '@/hooks/useNotification'
import { useAuthStore } from '@/store/authStore'
import type { Path } from 'react-hook-form'
import { medicamentoFieldsSchema, precioVentaValido, fechaVencimientoFutura, normalizarNombre } from '@meditrack/shared'
import { ApiError } from '@/utils/api'
import { getCurrencyCode } from '@/utils/formatters'

const formSchema = medicamentoFieldsSchema

type MedicamentoFormValues = z.infer<typeof formSchema>

const getSchema = (medicamentos: Medicamento[], excludeId?: string, editing = false) =>
  formSchema.refine(
    (data) => precioVentaValido(data.precioCompra, data.precioVenta),
    { message: 'El precio de venta debe ser mayor al de compra', path: ['precioVenta'] }
  ).refine(
    (data) => editing || fechaVencimientoFutura(data.fechaVencimiento),
    { message: 'Debe ser una fecha futura', path: ['fechaVencimiento'] }
  ).refine(
    (val) => {
      const nombreLower = normalizarNombre(val.nombre)
      const presentacion = normalizarNombre(val.presentacion)
      const laboratorio = normalizarNombre(val.laboratorio)
      return !medicamentos.some(
        (m) => normalizarNombre(m.nombre) === nombreLower &&
          normalizarNombre(m.presentacion) === presentacion &&
          normalizarNombre(m.laboratorio) === laboratorio &&
          m.id !== excludeId
      )
    },
    { message: 'Ya existe este medicamento con la misma presentación y laboratorio', path: ['nombre'] }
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
  const { notificar } = useNotification()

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
    setFocus,
    setError,
    reset,
    formState: { errors, isSubmitting }
  } = useForm(
    getSchema(medicamentos, medicamento?.id, !!medicamento),
    defaultValues
  )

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
      if (error instanceof ApiError) {
        for (const detail of error.details) {
          const field = detail.path[0]
          if (typeof field === 'string' && field in formSchema.shape) {
            setError(field as Path<MedicamentoFormValues>, { type: 'server', message: detail.message })
          }
        }
      }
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
      <form onSubmit={handleSubmit(onSubmit, invalid => {
        const firstInvalid = Object.keys(invalid)[0] as Path<MedicamentoFormValues> | undefined
        if (firstInvalid) setFocus(firstInvalid)
      })} className="space-y-6 max-w-3xl">
        {Object.keys(errors).length > 0 && <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">Hay {Object.keys(errors).length} campo(s) por corregir. Revisa los mensajes antes de guardar.</div>}
        <section className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm border border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Información General</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="med-nombre" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nombre</label>
              <input id="med-nombre" aria-invalid={!!errors.nombre} aria-describedby={errors.nombre ? 'med-nombre-error' : undefined} {...register('nombre')} className={inputClass(!!errors.nombre)} placeholder="Nombre comercial" />
              {errors.nombre && <p id="med-nombre-error" className="text-red-500 text-xs mt-1">{errors.nombre.message}</p>}
            </div>
            <div>
              <label htmlFor="med-principio" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Principio Activo</label>
              <input id="med-principio" aria-invalid={!!errors.principioActivo} aria-describedby={errors.principioActivo ? 'med-principio-error' : undefined} {...register('principioActivo')} className={inputClass(!!errors.principioActivo)} placeholder="Ej. Paracetamol" />
              {errors.principioActivo && <p id="med-principio-error" className="text-red-500 text-xs mt-1">{errors.principioActivo.message}</p>}
            </div>
            <div>
              <label htmlFor="med-categoria" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Categoría</label>
              <select id="med-categoria" aria-invalid={!!errors.categoria} aria-describedby={errors.categoria ? 'med-categoria-error' : undefined} {...register('categoria')} className={inputClass(!!errors.categoria)}>
                <option value="">Seleccionar...</option>
                {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              {errors.categoria && <p id="med-categoria-error" className="text-red-500 text-xs mt-1">{errors.categoria.message}</p>}
            </div>
            <div>
              <label htmlFor="med-presentacion" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Presentación</label>
              <select id="med-presentacion" aria-invalid={!!errors.presentacion} aria-describedby={errors.presentacion ? 'med-presentacion-error' : undefined} {...register('presentacion')} className={inputClass(!!errors.presentacion)}>
                <option value="">Seleccionar...</option>
                {PRESENTACIONES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              {errors.presentacion && <p id="med-presentacion-error" className="text-red-500 text-xs mt-1">{errors.presentacion.message}</p>}
            </div>
            <div className="md:col-span-2">
              <label htmlFor="med-laboratorio" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Laboratorio</label>
              <input id="med-laboratorio" aria-invalid={!!errors.laboratorio} aria-describedby={errors.laboratorio ? 'med-laboratorio-error' : undefined} {...register('laboratorio')} className={inputClass(!!errors.laboratorio)} placeholder="Nombre del laboratorio" />
              {errors.laboratorio && <p id="med-laboratorio-error" className="text-red-500 text-xs mt-1">{errors.laboratorio.message}</p>}
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm border border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Información Comercial</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              {usuario?.rol === 'ADMIN' ? <label htmlFor="med-compra" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Precio de Compra ({getCurrencyCode()})</label> : <p className="mb-1 text-sm font-medium text-gray-700 dark:text-gray-300">Precio de Compra ({getCurrencyCode()})</p>}
              {usuario?.rol === 'ADMIN' ? <input id="med-compra" aria-invalid={!!errors.precioCompra} aria-describedby={errors.precioCompra ? 'med-compra-error' : undefined} type="number" min="0" step="0.01" {...register('precioCompra', { valueAsNumber: true })} className={inputClass(!!errors.precioCompra)} /> : <p className="rounded border p-2 text-sm text-gray-500">Solo administrador</p>}
              {errors.precioCompra && <p id="med-compra-error" className="text-red-500 text-xs mt-1">{errors.precioCompra.message}</p>}
            </div>
            <div>
              {usuario?.rol === 'ADMIN' ? <label htmlFor="med-venta" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Precio de Venta ({getCurrencyCode()})</label> : <p className="mb-1 text-sm font-medium text-gray-700 dark:text-gray-300">Precio de Venta ({getCurrencyCode()})</p>}
              {usuario?.rol === 'ADMIN' ? <input id="med-venta" aria-invalid={!!errors.precioVenta} aria-describedby={errors.precioVenta ? 'med-venta-error' : undefined} type="number" min="0" step="0.01" {...register('precioVenta', { valueAsNumber: true })} className={inputClass(!!errors.precioVenta)} /> : medicamento ? <p className="rounded border p-2 text-sm">{medicamento.precioVenta} {getCurrencyCode()}</p> : <p className="rounded border p-2 text-sm text-gray-500">Lo configurará un administrador</p>}
              {errors.precioVenta && <p id="med-venta-error" className="text-red-500 text-xs mt-1">{errors.precioVenta.message}</p>}
            </div>
            <div className="md:col-span-2">
              <label htmlFor="med-ubicacion" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ubicación Física</label>
              <input id="med-ubicacion" {...register('ubicacion')} className={inputClass(false)} placeholder="Ej. Estante A1, Gaveta B2" />
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm border border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Información de Inventario</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="med-stock" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{medicamento ? 'Stock actual' : 'Stock inicial'}</label>
              <input id="med-stock" aria-invalid={!!errors.stock} aria-describedby={errors.stock ? 'med-stock-error' : undefined} type="number" min="0" readOnly={!!medicamento || usuario?.rol !== 'ADMIN'} {...register('stock', { valueAsNumber: true })} className={inputClass(!!errors.stock)} />
              {usuario?.rol !== 'ADMIN' && <p className="mt-1 text-xs text-gray-400">El stock se registra al recibir una compra.</p>}
              {errors.stock && <p id="med-stock-error" className="text-red-500 text-xs mt-1">{errors.stock.message}</p>}
            </div>
            <div>
              <label htmlFor="med-stock-minimo" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Stock Mínimo</label>
              <input id="med-stock-minimo" aria-invalid={!!errors.stockMinimo} aria-describedby={errors.stockMinimo ? 'med-stock-minimo-error' : undefined} type="number" min="0" {...register('stockMinimo', { valueAsNumber: true })} className={inputClass(!!errors.stockMinimo)} />
              <p className="text-xs text-gray-400 mt-1">Sugerido: 5.</p>
              {errors.stockMinimo && <p id="med-stock-minimo-error" className="text-red-500 text-xs mt-1">{errors.stockMinimo.message}</p>}
            </div>
            <div>
              <label htmlFor="med-lote" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Lote</label>
              <input id="med-lote" aria-invalid={!!errors.lote} aria-describedby={errors.lote ? 'med-lote-error' : undefined} {...register('lote')} className={inputClass(!!errors.lote)} placeholder="Ej. LOT-2024-001" />
              {errors.lote && <p id="med-lote-error" className="text-red-500 text-xs mt-1">{errors.lote.message}</p>}
            </div>
            <div>
              <label htmlFor="med-barcode" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Código de barras (opcional)</label>
              <input id="med-barcode" aria-invalid={!!errors.codigoBarras} aria-describedby={errors.codigoBarras ? 'med-barcode-error' : undefined} {...register('codigoBarras')} className={inputClass(!!errors.codigoBarras)} placeholder="EAN/UPC" />
              {errors.codigoBarras && <p id="med-barcode-error" className="text-red-500 text-xs mt-1">{errors.codigoBarras.message}</p>}
            </div>
            <div>
              <label htmlFor="med-vencimiento" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Fecha de Vencimiento</label>
              <input id="med-vencimiento" aria-invalid={!!errors.fechaVencimiento} aria-describedby={errors.fechaVencimiento ? 'med-vencimiento-error' : undefined} type="date" {...register('fechaVencimiento')} className={inputClass(!!errors.fechaVencimiento)} />
              {errors.fechaVencimiento && <p id="med-vencimiento-error" className="text-red-500 text-xs mt-1">{errors.fechaVencimiento.message}</p>}
            </div>
            <div className="flex items-center gap-2 pt-6">
              <input type="checkbox" id="requiereReceta" {...register('requiereReceta')} className="w-4 h-4 rounded border-gray-300 text-teal-600" />
              <label htmlFor="requiereReceta" className="text-sm text-gray-700 dark:text-gray-300">Requiere receta médica</label>
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm border border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Notas Adicionales</h2>
          <label htmlFor="med-notas" className="sr-only">Notas adicionales</label>
          <textarea
            id="med-notas"
            {...register('notas')}
            rows={3}
            className={inputClass(false)}
            placeholder="Contraindicaciones, observaciones..."
          />
        </section>

        <div className="flex justify-end gap-3">
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-6 py-2.5 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium shadow-sm hover:shadow-md"
          >
            {isSubmitting ? 'Guardando…' : medicamento ? 'Actualizar Medicamento' : 'Registrar Medicamento'}
          </button>
        </div>
      </form>
    </>
  )
}

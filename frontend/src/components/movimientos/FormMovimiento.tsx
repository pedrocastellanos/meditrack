import { useEffect, useState } from 'react'
import { MOTIVOS_ENTRADA, MOTIVOS_SALIDA } from '@/data/constants'
import { useMedicamentosStore } from '@/store/medicamentosStore'
import { useNotification } from '@/hooks/useNotification'
import { api } from '@/utils/api'
import type { LoteInventario } from '@/data/types'
import { useMutation } from '@/hooks/useMutation'

interface Props {
  medicamentoId: string
  stockActual: number
  onSuccess?: () => void
}

type TipoMov = 'entrada' | 'salida'

export default function FormMovimiento({ medicamentoId, stockActual, onSuccess }: Props) {
  const [tipo, setTipo] = useState<TipoMov>('entrada')
  const [cantidad, setCantidad] = useState('1')
  const [observacion, setObservacion] = useState('')
  const [ajusteFisico, setAjusteFisico] = useState(false)
  const [lotes, setLotes] = useState<LoteInventario[]>([])
  const [loteId, setLoteId] = useState('')
  const [motivo, setMotivo] = useState<string>(MOTIVOS_ENTRADA[0])
  const { notificar } = useNotification()
  const registrarMovimiento = useMedicamentosStore((s) => s.registrarMovimiento)
  const { mutateAsync, isPending, pendingRef } = useMutation(registrarMovimiento)
  const cantidadValida = cantidad.trim() !== '' && Number.isInteger(Number(cantidad)) && (ajusteFisico ? Number(cantidad) >= 0 : Number(cantidad) > 0)

  useEffect(() => {
    let active = true
    void api.listarLotes().then(items => {
      if (active) setLotes(items.filter(lote => lote.medicamentoId === medicamentoId))
    }).catch(() => { if (active) setLotes([]) })
    return () => { active = false }
  }, [medicamentoId])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (pendingRef.current) return
    const amount = Number(cantidad)
    if (cantidad.trim() === '' || !Number.isInteger(amount) || (ajusteFisico ? amount < 0 : amount <= 0)) {
      notificar(ajusteFisico ? 'El conteo debe ser un entero igual o mayor que cero' : 'La cantidad debe ser un entero mayor que cero', 'error')
      return
    }
    const effectiveType = ajusteFisico ? (amount === stockActual ? null : amount > stockActual ? 'entrada' : 'salida') : tipo
    const effectiveAmount = ajusteFisico ? Math.abs(amount - stockActual) : amount
    if (ajusteFisico && amount === stockActual) { notificar('El conteo coincide con el stock actual', 'advertencia'); return }
    if (ajusteFisico && observacion.trim() === '') {
      notificar('Añade una observación del conteo físico', 'error')
      return
    }
    if (effectiveType === 'salida' && effectiveAmount > stockActual) {
      notificar('No hay suficiente stock disponible para esta salida', 'error')
      return
    }
    if (effectiveType === 'entrada' && lotes.length > 0 && !loteId) {
      notificar('Selecciona el lote al que se agregarán las unidades', 'error')
      return
    }
    try {
      await mutateAsync(medicamentoId, effectiveType ?? tipo, effectiveAmount, motivo, observacion.trim() || undefined, loteId || undefined)
    } catch (error) {
      notificar(error instanceof Error ? error.message : 'No se pudo registrar el movimiento', 'error')
      return
    }
    notificar(ajusteFisico ? `Ajuste por conteo físico registrado: ${amount} unidades` : `${tipo === 'entrada' ? 'Entrada' : 'Salida'} de ${amount} unidad(es) registrada`, 'exito')
    setCantidad('1')
    setObservacion('')
    setLoteId('')
    onSuccess?.()
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm border border-gray-200 dark:border-gray-700 space-y-4">
        <h3 className="font-semibold text-gray-900 dark:text-white">Registrar Movimiento</h3>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => { setTipo('entrada'); setMotivo(MOTIVOS_ENTRADA[0]) }}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
              tipo === 'entrada'
                ? 'bg-green-500 text-white'
                : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
            }`}
          >
            + Entrada
          </button>
          <button
            type="button"
            onClick={() => { setTipo('salida'); setMotivo(MOTIVOS_SALIDA[0]) }}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
              tipo === 'salida'
                ? 'bg-red-500 text-white'
                : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
            }`}
          >
            - Salida
          </button>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={ajusteFisico} onChange={e => {
            setAjusteFisico(e.target.checked)
            setMotivo(e.target.checked ? 'Ajuste de inventario' : tipo === 'entrada' ? MOTIVOS_ENTRADA[0] : MOTIVOS_SALIDA[0])
          }} />
          Ajuste por conteo físico
        </label>

        <p className="text-sm text-gray-500 dark:text-gray-400">
          Stock actual: <span className="font-bold text-gray-900 dark:text-white">{stockActual} unidades</span>
        </p>

        <div>
          <label htmlFor="movement-quantity" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{ajusteFisico ? 'Cantidad contada físicamente' : 'Cantidad'}</label>
          <input
            id="movement-quantity"
            type="number"
            min={ajusteFisico ? 0 : 1}
            step={1}
            value={cantidad}
            aria-invalid={!cantidadValida}
            aria-describedby={!cantidadValida ? 'movement-quantity-error' : undefined}
            onChange={(e) => setCantidad(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          {!cantidadValida && <p id="movement-quantity-error" className="mt-1 text-xs text-red-600"> {ajusteFisico ? 'Introduce un conteo entero igual o mayor que cero.' : 'Introduce una cantidad entera mayor que cero.'}</p>}
        </div>

        <div>
          <label htmlFor="movement-reason" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Motivo</label>
          <select
            id="movement-reason"
            disabled={ajusteFisico}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            {(tipo === 'entrada' ? MOTIVOS_ENTRADA : MOTIVOS_SALIDA).map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="movement-note" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Observación (opcional)</label>
          <textarea id="movement-note" maxLength={500} value={observacion} onChange={e => setObservacion(e.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-700" />
        </div>
        {lotes.length > 0 && (tipo === 'entrada' || ajusteFisico) && <div>
          <label htmlFor="movement-lot" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Lote {tipo === 'entrada' || ajusteFisico ? 'de entrada/ajuste' : '(opcional para salida FEFO)'}</label>
          <select id="movement-lot" value={loteId} onChange={event => setLoteId(event.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-700">
            <option value="">Automático (FEFO)</option>
            {lotes.filter(lote => tipo === 'entrada' || ajusteFisico || lote.cantidad > 0).map(lote => <option key={lote.id} value={lote.id} disabled={lote.cantidad === 0 && tipo === 'salida' && !ajusteFisico}>{lote.codigo} · {lote.cantidad} unidades · vence {lote.fechaVencimiento}</option>)}
          </select>
        </div>}

        <button
          type="submit"
          disabled={isPending}
          className={`w-full py-2.5 rounded-lg text-white font-medium transition-colors ${
            tipo === 'entrada' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
          }`}
        >
          {isPending ? 'Guardando…' : `Registrar ${ajusteFisico ? 'ajuste' : tipo === 'entrada' ? 'Entrada' : 'Salida'}`}
        </button>
      </form>
    </>
  )
}

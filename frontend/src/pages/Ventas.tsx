import { useCallback, useEffect, useState } from 'react'
import { api } from '@/utils/api'
import type { DetalleVenta, Venta } from '@/data/types'

export default function Ventas() {
  const [sales, setSales] = useState<Venta[]>([])
  const [error, setError] = useState<string | null>(null)
  const refresh = useCallback(async () => setSales(await api.listarVentas()), [])
  useEffect(() => { void refresh().catch(e => setError(e instanceof Error ? e.message : 'No se pudo cargar el historial')) }, [refresh])

  const cancel = async (sale: Venta) => {
    if (!window.confirm(`¿Anular la venta ${sale.numero}?`)) return
    const motivo = window.prompt('Motivo de anulación (obligatorio)')
    if (!motivo || motivo.trim().length < 3) return
    try { await api.anularVenta(sale.id, motivo); await refresh() } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo anular la venta') }
  }
  const refundItem = async (sale: Venta, item: DetalleVenta) => {
    const quantity = Number(window.prompt(`Cantidad a devolver de ${item.nombre} (máx. ${item.cantidad})`, '1'))
    if (!Number.isInteger(quantity) || quantity <= 0) return
    const reason = window.prompt('Motivo de la devolución')
    if (!reason) return
    const method = window.prompt('Método de reembolso: EFECTIVO, TARJETA o TRANSFERENCIA', 'EFECTIVO')?.toUpperCase()
    if (!method || !['EFECTIVO', 'TARJETA', 'TRANSFERENCIA'].includes(method)) return
    try { await api.devolverVenta(sale.id, { motivo: reason, metodoReembolso: method as 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA', items: [{ detalleVentaId: item.id, cantidad: quantity }] }); await refresh() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo registrar la devolución') }
  }
  const printReceipt = (sale: Venta) => {
    const receipt = window.open('', '_blank', 'width=420,height=700')
    if (!receipt) { setError('El navegador bloqueó la ventana de impresión'); return }
    receipt.document.write('<!doctype html><html><head><title>Ticket MediTrack</title><style>body{font:14px monospace;max-width:360px;margin:20px auto;color:#111}.center{text-align:center}.line{display:flex;justify-content:space-between;gap:8px}hr{border:0;border-top:1px dashed #333;margin:12px 0}</style></head><body></body></html>')
    receipt.document.close()
    const center = receipt.document.createElement('h2'); center.className = 'center'; center.textContent = 'Farmacia · Ticket'
    const number = receipt.document.createElement('p'); number.className = 'center'; number.textContent = `${sale.numero} · ${new Date(sale.fecha).toLocaleString('es')}`
    receipt.document.body.append(center, number)
    const rule = receipt.document.createElement('hr'); receipt.document.body.append(rule)
    for (const item of sale.items) {
      const line = receipt.document.createElement('p'); line.className = 'line'
      const name = receipt.document.createElement('span'); name.textContent = `${item.cantidad} × ${item.nombre}`
      const amount = receipt.document.createElement('span'); amount.textContent = `${sale.moneda} ${item.total.toFixed(2)}`
      line.append(name, amount); receipt.document.body.append(line)
    }
    const total = receipt.document.createElement('p'); total.className = 'line'; total.textContent = `Total ${sale.moneda} ${sale.total.toFixed(2)}`; receipt.document.body.append(total)
    const payment = receipt.document.createElement('p'); payment.textContent = sale.pagos.map(p => `${p.metodo} ${sale.moneda} ${p.monto.toFixed(2)}`).join(' · '); receipt.document.body.append(payment)
    receipt.focus(); receipt.print(); receipt.close()
  }

  return <section className="overflow-hidden rounded-xl border bg-white dark:border-gray-700 dark:bg-gray-800">
    {error && <p role="alert" className="p-4 text-sm text-red-600">{error}</p>}
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-gray-50 dark:bg-gray-700"><tr><th className="p-3">Venta</th><th className="p-3">Fecha</th><th className="p-3">Cajero</th><th className="p-3">Total</th><th className="p-3">Estado / acciones</th></tr></thead><tbody>{sales.map(sale => <tr key={sale.id} className="border-t align-top dark:border-gray-700"><td className="p-3">{sale.numero}<details className="mt-1"><summary className="cursor-pointer text-xs text-teal-700">Artículos y pagos</summary><div className="mt-2 space-y-1">{sale.items.map(item => <div key={item.id} className="flex justify-between gap-2 text-xs"><span>{item.nombre} × {item.cantidad}</span><span>{item.total.toFixed(2)} <button className="ml-1 text-teal-700 underline" onClick={() => void refundItem(sale, item)}>Devolver</button></span></div>)}<p className="text-xs text-gray-500">{sale.pagos.map(payment => `${payment.metodo}: ${payment.monto}`).join(' · ')}</p></div></details></td><td className="p-3">{new Date(sale.fecha).toLocaleString('es')}</td><td className="p-3">{sale.usuario?.nombre ?? '—'}</td><td className="p-3 font-semibold">{sale.moneda} {sale.total.toFixed(2)}</td><td className="space-y-2 p-3"><span className="block">{sale.estado}</span><button onClick={() => printReceipt(sale)} className="block text-xs text-teal-700 underline">Reimprimir ticket</button>{sale.estado === 'COMPLETADA' && <button onClick={() => void cancel(sale)} className="text-xs text-red-600 underline">Anular</button>}</td></tr>)}</tbody></table></div>
    {sales.length === 0 && <p className="p-8 text-center text-gray-500">Todavía no hay ventas registradas.</p>}
  </section>
}

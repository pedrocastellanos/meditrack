import { useEffect, useState } from 'react'
import { api } from '@/utils/api'
import type { ReporteVentas } from '@/data/types'

export default function Reportes() {
  const today = new Date().toISOString().slice(0, 10)
  const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)
  const [from, setFrom] = useState(monthAgo)
  const [to, setTo] = useState(today)
  const [report, setReport] = useState<ReporteVentas | null>(null)
  const [currency, setCurrency] = useState('CUP')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { void api.posConfig().then(config => setCurrency(config.moneda)).catch(() => undefined) }, [])
  const generate = async (event: React.FormEvent) => {
    event.preventDefault(); setError(null)
    try { setReport(await api.reporteVentas(from, `${to}T23:59:59.999Z`)) }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo generar el reporte') }
  }
  return <div className="space-y-5">
    <form onSubmit={generate} className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-800"><label className="text-sm">Desde<input required type="date" value={from} onChange={e => setFrom(e.target.value)} className="mt-1 block rounded border bg-transparent p-2" /></label><label className="text-sm">Hasta<input required type="date" value={to} onChange={e => setTo(e.target.value)} className="mt-1 block rounded border bg-transparent p-2" /></label><button className="rounded bg-teal-600 px-4 py-2 text-white">Generar reporte</button></form>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {report && <><div className="grid gap-3 sm:grid-cols-4">{[['Ventas netas', report.ingresos], ['Costo', report.costo], ['Margen', report.margen], ['N.º de ventas', report.numeroVentas]].map(([label, value]) => <div key={label as string} className="rounded-xl border bg-white p-4 dark:border-gray-700 dark:bg-gray-800"><p className="text-sm text-gray-500">{label}</p><p className="text-xl font-bold">{typeof value === 'number' && label !== 'N.º de ventas' ? new Intl.NumberFormat('es', { style: 'currency', currency }).format(value) : value}</p></div>)}</div>
      <section className="overflow-hidden rounded-xl border bg-white dark:border-gray-700 dark:bg-gray-800"><h2 className="p-5 text-lg font-semibold">Productos vendidos</h2><table className="w-full text-left text-sm"><thead className="bg-gray-50 dark:bg-gray-700"><tr><th className="p-3">Producto</th><th className="p-3">Unidades</th><th className="p-3">Ingresos</th></tr></thead><tbody>{report.porProducto.map(item => <tr key={item.medicamentoId} className="border-t dark:border-gray-700"><td className="p-3">{item.nombre}</td><td className="p-3">{item.unidades}</td><td className="p-3">{item.ingresos.toFixed(2)}</td></tr>)}</tbody></table></section>
    </>}
  </div>
}

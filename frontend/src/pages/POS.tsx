import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '@/utils/api'
import { useAuthStore } from '@/store/authStore'
import type { Medicamento, PaymentMethod, Venta } from '@/data/types'

type PagoDraft = { metodo: PaymentMethod; monto: number; referencia?: string }

export default function POS() {
  const user = useAuthStore(state => state.usuario)
  const [products, setProducts] = useState<Medicamento[]>([])
  const [cash, setCash] = useState<Awaited<ReturnType<typeof api.cajaActual>>>(null)
  const [branches, setBranches] = useState<{ id: string; nombre: string }[]>([])
  const [branchId, setBranchId] = useState(user?.sucursalId ?? '')
  const [config, setConfig] = useState({ moneda: 'CUP', impuestoPorcentaje: 0, descuentoMaximoCajero: 10 })
  const [cart, setCart] = useState<{ medicamento: Medicamento; cantidad: number }[]>([])
  const [search, setSearch] = useState('')
  const [discount, setDiscount] = useState(0)
  const [customer, setCustomer] = useState('')
  const [prescription, setPrescription] = useState('')
  const [payments, setPayments] = useState<PagoDraft[]>([{ metodo: 'EFECTIVO', monto: 0 }])
  const [opening, setOpening] = useState(0)
  const [cashCount, setCashCount] = useState(0)
  const [ticket, setTicket] = useState<Venta | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    const [currentCash, posConfig, branchList] = await Promise.all([api.cajaActual(), api.posConfig(), api.listarSucursales()])
    const activeBranch = currentCash?.sucursalId ?? (user?.rol !== 'ADMIN' ? user?.sucursalId : undefined) ?? (branchId || branchList.find(branch => branch.predeterminada)?.id || branchList[0]?.id)
    const medicineList = activeBranch ? await api.inventarioSucursal(activeBranch) : await api.listarMedicamentos()
    setProducts(medicineList)
    setCash(currentCash)
    setConfig(posConfig)
    setBranches(branchList)
    setBranchId(activeBranch ?? '')
  }, [user?.rol, user?.sucursalId, branchId])
  useEffect(() => { void refresh().catch(e => setError(e instanceof Error ? e.message : 'No se pudo cargar el POS')) }, [refresh])

  const subtotal = useMemo(() => cart.reduce((sum, line) => sum + line.medicamento.precioVenta * line.cantidad, 0), [cart])
  const descuento = subtotal * discount / 100
  const impuesto = (subtotal - descuento) * config.impuestoPorcentaje / 100
  const total = Math.round((subtotal - descuento + impuesto + Number.EPSILON) * 100) / 100
  useEffect(() => { setPayments(current => current.length === 1 ? [{ ...current[0], monto: total }] : current) }, [total])
  const filtered = products.filter(m => `${m.nombre} ${m.principioActivo} ${m.codigoBarras ?? ''}`.toLowerCase().includes(search.toLowerCase()))

  const addProduct = (product: Medicamento) => {
    setCart(current => {
      const existing = current.find(line => line.medicamento.id === product.id)
      if (existing) return current.map(line => line.medicamento.id === product.id ? { ...line, cantidad: Math.min(product.stock, line.cantidad + 1) } : line)
      return product.stock > 0 ? [...current, { medicamento: product, cantidad: 1 }] : current
    })
    setSearch('')
  }

  const scanOrSearch = (event: React.FormEvent) => {
    event.preventDefault()
    const exact = products.find(product => product.codigoBarras && product.codigoBarras === search.trim())
    if (exact) addProduct(exact)
  }

  const updateQuantity = (id: string, value: number) => setCart(current => current.map(line => line.medicamento.id === id ? { ...line, cantidad: Math.max(1, Math.min(line.medicamento.stock, value || 1)) } : line))
  const setPayment = (index: number, patch: Partial<PagoDraft>) => setPayments(current => current.map((payment, i) => i === index ? { ...payment, ...patch } : payment))

  const handleSale = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null); setBusy(true)
    try {
      const sale = await api.crearVenta({ items: cart.map(line => ({ medicamentoId: line.medicamento.id, cantidad: line.cantidad })), pagos: payments, descuentoPorcentaje: discount, clienteNombre: customer || undefined, recetaRef: prescription || undefined, sucursalId: branchId || undefined })
      setTicket(sale); setCart([]); setDiscount(0); setCustomer(''); setPrescription(''); setPayments([{ metodo: 'EFECTIVO', monto: 0 }])
      await refresh()
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo registrar la venta') }
    finally { setBusy(false) }
  }

  const handleOpenCash = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(null)
    try { await api.abrirCaja(opening, branchId || undefined); await refresh() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo abrir la caja') }
    finally { setBusy(false) }
  }

  const handleCloseCash = async () => {
    setBusy(true); setError(null)
    try { await api.cerrarCaja(cashCount); await refresh() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cerrar la caja') }
    finally { setBusy(false) }
  }

  const formatMoney = (value: number) => new Intl.NumberFormat('es', { style: 'currency', currency: config.moneda }).format(value)
  const printTicket = () => {
    const receipt = document.getElementById('pos-ticket-content')
    if (!receipt) return
    const printWindow = window.open('', '_blank', 'width=420,height=700')
    if (!printWindow) { setError('El navegador bloqueó la ventana de impresión'); return }
    printWindow.document.write(`<html><head><title>Ticket MediTrack</title><style>body{font:14px monospace;max-width:360px;margin:20px auto;color:#111}.center{text-align:center}hr{border:0;border-top:1px dashed #333;margin:12px 0}.line{display:flex;justify-content:space-between;gap:8px}</style></head><body>${receipt.innerHTML}</body></html>`)
    printWindow.document.close(); printWindow.focus(); printWindow.print(); printWindow.close()
  }

  if (!cash) return <div className="mx-auto max-w-md rounded-xl border bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800">
    <h2 className="mb-2 text-xl font-semibold">Abrir caja</h2><p className="mb-4 text-sm text-gray-500">Inicia tu turno registrando el efectivo inicial.</p>
    {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
    <form onSubmit={handleOpenCash} className="space-y-4">{user?.rol === 'ADMIN' && <label className="block text-sm">Sucursal<select required value={branchId} onChange={e => setBranchId(e.target.value)} className="mt-1 w-full rounded border bg-transparent p-2">{branches.map(branch => <option key={branch.id} value={branch.id}>{branch.nombre}</option>)}</select></label>}<label className="block text-sm">Monto inicial<input type="number" min="0" step="0.01" required value={opening} onChange={e => setOpening(Number(e.target.value))} className="mt-1 w-full rounded border bg-transparent p-2" /></label><button disabled={busy} className="w-full rounded bg-teal-600 p-2 text-white">Abrir caja</button></form>
  </div>

  return <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
    <section className="rounded-xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-800">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Punto de venta</h2><p className="text-sm text-gray-500">Caja abierta · {user?.nombre}</p></div><button disabled={!ticket} onClick={printTicket} className="print:hidden rounded border px-3 py-2 text-sm disabled:opacity-50">Imprimir último ticket</button></div>
      <form onSubmit={scanOrSearch} className="mb-4"><label htmlFor="pos-search" className="sr-only">Buscar medicamento o escanear código</label><input id="pos-search" autoFocus value={search} onChange={e => setSearch(e.target.value)} placeholder="Escanea código de barras o busca medicamento…" className="w-full rounded-lg border bg-transparent px-4 py-3" /></form>
      <div className="grid max-h-[55vh] grid-cols-1 gap-2 overflow-auto sm:grid-cols-2">
        {filtered.slice(0, 80).map(product => <button key={product.id} onClick={() => addProduct(product)} disabled={product.stock <= 0} className="flex justify-between rounded-lg border p-3 text-left hover:border-teal-500 disabled:opacity-40"><span><span className="block font-medium">{product.nombre}</span><span className="text-xs text-gray-500">Stock {product.stock}{product.requiereReceta ? ' · Requiere receta' : ''}</span></span><span className="font-semibold">{formatMoney(product.precioVenta)}</span></button>)}
      </div>
    </section>

    <div className="rounded-xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-800">
      <form onSubmit={handleSale} className="space-y-4">
      <h2 className="text-xl font-semibold">Venta actual</h2>
      <div className="max-h-48 space-y-2 overflow-auto">{cart.map(line => <div key={line.medicamento.id} className="flex items-center justify-between gap-2 border-b pb-2 text-sm"><span className="min-w-0 flex-1 truncate">{line.medicamento.nombre}<span className="block text-xs text-gray-500">{formatMoney(line.medicamento.precioVenta)} c/u</span></span><input aria-label={`Cantidad ${line.medicamento.nombre}`} type="number" min="1" max={line.medicamento.stock} value={line.cantidad} onChange={e => updateQuantity(line.medicamento.id, Number(e.target.value))} className="w-16 rounded border bg-transparent p-1" /><button type="button" aria-label={`Quitar ${line.medicamento.nombre}`} onClick={() => setCart(current => current.filter(item => item.medicamento.id !== line.medicamento.id))} className="text-red-600">×</button></div>)}{cart.length === 0 && <p className="py-4 text-center text-sm text-gray-500">Escanea o agrega productos a la venta.</p>}</div>
      <label className="block text-sm">Cliente (opcional)<input value={customer} onChange={e => setCustomer(e.target.value)} className="mt-1 w-full rounded border bg-transparent p-2" /></label>
      {cart.some(line => line.medicamento.requiereReceta) && <label className="block text-sm">Referencia de receta requerida<input required value={prescription} onChange={e => setPrescription(e.target.value)} className="mt-1 w-full rounded border bg-transparent p-2" /></label>}
      <label className="block text-sm">Descuento (%)<input type="number" min="0" max={user?.rol === 'CAJERO' ? config.descuentoMaximoCajero : 100} step="0.01" value={discount} onChange={e => setDiscount(Number(e.target.value))} className="mt-1 w-full rounded border bg-transparent p-2" /></label>
      <div className="space-y-1 border-t pt-3 text-sm"><p className="flex justify-between"><span>Subtotal</span><span>{formatMoney(subtotal)}</span></p><p className="flex justify-between"><span>Descuento</span><span>-{formatMoney(descuento)}</span></p><p className="flex justify-between"><span>Impuesto ({config.impuestoPorcentaje}%)</span><span>{formatMoney(impuesto)}</span></p><p className="flex justify-between text-lg font-bold"><span>Total</span><span>{formatMoney(total)}</span></p></div>
      <div className="space-y-2"><div className="flex items-center justify-between"><h3 className="font-medium">Pagos combinables</h3><button type="button" onClick={() => setPayments(current => [...current, { metodo: 'TARJETA', monto: 0 }])} className="text-xs text-teal-700">+ Agregar pago</button></div>{payments.map((payment, index) => <div key={index} className="flex gap-2"><select value={payment.metodo} onChange={e => setPayment(index, { metodo: e.target.value as PaymentMethod })} className="min-w-0 flex-1 rounded border bg-transparent p-2"><option value="EFECTIVO">Efectivo</option><option value="TARJETA">Tarjeta</option><option value="TRANSFERENCIA">Transferencia</option></select><input type="number" min="0.01" step="0.01" required aria-label={`Monto de pago ${index + 1}`} value={payment.monto} onChange={e => setPayment(index, { monto: Number(e.target.value) })} className="w-28 rounded border bg-transparent p-2" />{payments.length > 1 && <button type="button" aria-label="Quitar pago" onClick={() => setPayments(current => current.filter((_, i) => i !== index))}>×</button>}</div>)}</div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={busy || cart.length === 0} className="w-full rounded-lg bg-teal-600 p-3 font-semibold text-white disabled:opacity-50">{busy ? 'Procesando…' : `Cobrar ${formatMoney(total)}`}</button>
      </form>
      <details className="print:hidden border-t pt-3"><summary className="cursor-pointer text-sm">Cerrar caja</summary><p className="mt-2 text-sm">Efectivo esperado: {formatMoney(cash.cierreEsperado)}</p><div className="mt-2 flex gap-2"><label className="sr-only" htmlFor="cash-count">Efectivo contado</label><input id="cash-count" type="number" min="0" step="0.01" value={cashCount} onChange={e => setCashCount(Number(e.target.value))} className="min-w-0 flex-1 rounded border bg-transparent p-2" /><button type="button" disabled={busy} onClick={() => void handleCloseCash()} className="rounded bg-gray-700 px-3 text-white disabled:opacity-50">{busy ? 'Cerrando…' : 'Cerrar y arquear'}</button></div></details>
    </div>

    {ticket && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"><article className="w-full max-w-sm rounded-xl bg-white p-6 text-gray-900 shadow-xl"><div id="pos-ticket-content"><h2 className="center text-xl font-bold">Farmacia · Ticket</h2><p className="center text-xs">{ticket.numero} · {new Date(ticket.fecha).toLocaleString('es')}</p><hr className="my-3" />{ticket.items.map(item => <p key={item.id} className="line text-sm"><span>{item.cantidad} × {item.nombre}</span><span>{formatMoney(item.total)}</span></p>)}<hr className="my-3" /><p className="line font-bold"><span>Total</span><span>{formatMoney(ticket.total)}</span></p><p className="mt-2 text-xs">Pagado con: {ticket.pagos.map(payment => `${payment.metodo} ${formatMoney(payment.monto)}`).join(' · ')}</p></div><div className="mt-4 flex gap-2"><button onClick={printTicket} className="flex-1 rounded bg-teal-600 p-2 text-white">Imprimir</button><button onClick={() => setTicket(null)} className="rounded border px-4">Nueva venta</button></div></article></div>}
  </div>
}

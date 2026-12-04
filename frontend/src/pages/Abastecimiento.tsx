import { useCallback, useEffect, useState } from 'react'
import { api } from '@/utils/api'
import { useAuthStore } from '@/store/authStore'
import type { CompraInventario, LoteInventario, Medicamento, Sucursal, TransferenciaInventario } from '@/data/types'

export default function Abastecimiento() {
  const role = useAuthStore(state => state.usuario?.rol)
  const branchAssigned = useAuthStore(state => state.usuario?.sucursalId)
  const [products, setProducts] = useState<Medicamento[]>([])
  const [branches, setBranches] = useState<Sucursal[]>([])
  const [suppliers, setSuppliers] = useState<{ id: string; nombre: string; activo?: boolean }[]>([])
  const [lots, setLots] = useState<LoteInventario[]>([])
  const [purchases, setPurchases] = useState<CompraInventario[]>([])
  const [transfers, setTransfers] = useState<TransferenciaInventario[]>([])
  const [branchId, setBranchId] = useState(branchAssigned ?? '')
  const [supplierId, setSupplierId] = useState('')
  const [productId, setProductId] = useState('')
  const [lotCode, setLotCode] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [expiry, setExpiry] = useState('')
  const [cost, setCost] = useState(0)
  const [supplierName, setSupplierName] = useState('')
  const [branchName, setBranchName] = useState('')
  const [destinationId, setDestinationId] = useState('')
  const [transferReason, setTransferReason] = useState('')
  const [transferQuantity, setTransferQuantity] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    const [medicineList, branchList, supplierList, lotList, purchaseList, transferList] = await Promise.all([
      api.listarMedicamentos(), api.listarSucursales(role === 'ADMIN'), api.listarProveedores(role === 'ADMIN'), api.listarLotes(role === 'ADMIN' ? branchId || undefined : branchAssigned ?? undefined), api.listarCompras(), api.listarTransferencias(role === 'ADMIN' ? undefined : branchAssigned ?? undefined)
    ])
    setProducts(medicineList); setBranches(branchList); setSuppliers(supplierList); setLots(lotList); setPurchases(purchaseList); setTransfers(transferList)
    setBranchId(current => role !== 'ADMIN' ? branchAssigned ?? (current || branchList.find(branch => branch.predeterminada)?.id || branchList.find(branch => branch.activa !== false)?.id || '') : (branchList.some(branch => branch.id === current && branch.activa !== false) ? current : branchList.find(branch => branch.activa !== false)?.id || ''))
    setProductId(current => current || medicineList[0]?.id || '')
    setSupplierId(current => current || supplierList.find(supplier => supplier.activo !== false)?.id || '')
    setDestinationId(current => current || branchList.find(branch => branch.activa !== false && branch.id !== branchId)?.id || '')
  }, [branchAssigned, branchId, role])
  useEffect(() => { void refresh().catch(e => setError(e instanceof Error ? e.message : 'No se pudo cargar abastecimiento')) }, [refresh])

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true); setError(null)
    try { await action(); await refresh() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar la operación') }
    finally { setBusy(false) }
  }

  const createSupplier = (event: React.FormEvent) => {
    event.preventDefault()
    if (supplierName.trim()) void run(async () => { const result = await api.crearProveedor({ nombre: supplierName.trim() }); setSupplierName(''); setSupplierId((result as { id: string }).id) })
  }
  const createBranch = (event: React.FormEvent) => {
    event.preventDefault()
    if (branchName.trim()) void run(async () => { const result = await api.crearSucursal(branchName.trim()); setBranchName(''); setBranchId((result as { id: string }).id) })
  }
  const receive = (event: React.FormEvent) => {
    event.preventDefault()
    void run(() => api.crearCompra({ proveedorId: supplierId, sucursalId: branchId || undefined, items: [{ medicamentoId: productId, codigoLote: lotCode, cantidad: quantity, fechaVencimiento: expiry, ...(role === 'ADMIN' ? { costoUnitario: cost } : {}) }] }))
  }
  const transfer = (event: React.FormEvent) => {
    event.preventDefault()
    if (!branchId || !destinationId || !productId) return
    void run(() => api.crearTransferencia(branchId, { destinoId: destinationId, motivo: transferReason, items: [{ medicamentoId: productId, cantidad: transferQuantity }] }))
  }
  const adjustLot = (lot: LoteInventario) => {
    const next = window.prompt(`Nueva cantidad para ${lot.codigo} (actual: ${lot.cantidad})`, String(lot.cantidad))
    const amount = Number(next)
    if (next === null || !Number.isInteger(amount) || amount < 0) return
    void run(() => api.actualizarLote(lot.id, { cantidad: amount }))
  }
  const updateLotExpiry = (lot: LoteInventario) => {
    const fechaVencimiento = window.prompt('Nueva fecha de vencimiento (AAAA-MM-DD)', lot.fechaVencimiento)
    if (!fechaVencimiento || !/^\d{4}-\d{2}-\d{2}$/.test(fechaVencimiento)) return
    void run(() => api.actualizarLote(lot.id, { fechaVencimiento }))
  }
  const editSupplier = (supplier: { id: string; nombre: string }) => {
    const nombre = window.prompt('Nombre del proveedor', supplier.nombre)
    if (!nombre || nombre.trim().length < 2) return
    void run(() => api.actualizarProveedor(supplier.id, { nombre: nombre.trim() }))
  }
  const toggleSupplier = (supplier: { id: string; nombre: string; activo?: boolean }) => {
    void run(() => api.actualizarProveedor(supplier.id, { activo: supplier.activo === false }))
  }
  const toggleBranch = (branch: Sucursal) => {
    void run(() => api.actualizarSucursal(branch.id, { activa: branch.activa === false }))
  }

  const today = new Date().toISOString().slice(0, 10)
  return <div className="space-y-6">
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="grid gap-5 lg:grid-cols-2">
      <form onSubmit={receive} className="space-y-3 rounded-xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-800">
        <h2 className="text-lg font-semibold">Recepción de compra y lote</h2>
        <label className="block text-sm">Sucursal<select required value={branchId} onChange={e => setBranchId(e.target.value)} disabled={role !== 'ADMIN'} className="mt-1 w-full rounded border bg-transparent p-2">{branches.filter(b => b.activa !== false).map(b => <option key={b.id} value={b.id}>{b.nombre}</option>)}</select></label>
        <label className="block text-sm">Proveedor<select required value={supplierId} onChange={e => setSupplierId(e.target.value)} className="mt-1 w-full rounded border bg-transparent p-2"><option value="">Selecciona proveedor</option>{suppliers.filter(s => s.activo !== false).map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}</select></label>
        <label className="block text-sm">Medicamento<select required value={productId} onChange={e => setProductId(e.target.value)} className="mt-1 w-full rounded border bg-transparent p-2">{products.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <div className="grid grid-cols-2 gap-3"><label className="text-sm">Código de lote<input required value={lotCode} onChange={e => setLotCode(e.target.value)} className="mt-1 w-full rounded border bg-transparent p-2" /></label><label className="text-sm">Cantidad<input required type="number" min="1" value={quantity} onChange={e => setQuantity(Number(e.target.value))} className="mt-1 w-full rounded border bg-transparent p-2" /></label><label className="text-sm">Vencimiento<input required type="date" min={today} value={expiry} onChange={e => setExpiry(e.target.value)} className="mt-1 w-full rounded border bg-transparent p-2" /></label>{role === 'ADMIN' && <label className="text-sm">Costo unitario<input required type="number" min="0.01" step="0.01" value={cost} onChange={e => setCost(Number(e.target.value))} className="mt-1 w-full rounded border bg-transparent p-2" /></label>}</div>
        <button disabled={busy || !supplierId || !productId} className="w-full rounded bg-teal-600 p-2 text-white">Registrar recepción</button>
      </form>

      <div className="space-y-4">
        <form onSubmit={createSupplier} className="flex gap-2 rounded-xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-800"><label className="sr-only" htmlFor="supplier-name">Nombre del proveedor</label><input id="supplier-name" required minLength={2} value={supplierName} onChange={e => setSupplierName(e.target.value)} placeholder="Nuevo proveedor" className="min-w-0 flex-1 rounded border bg-transparent p-2" /><button disabled={busy} className="rounded bg-teal-600 px-3 text-white">Agregar</button></form>
        {role === 'ADMIN' && <form onSubmit={createBranch} className="flex gap-2 rounded-xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-800"><label className="sr-only" htmlFor="branch-name">Nombre de sucursal</label><input id="branch-name" required minLength={2} value={branchName} onChange={e => setBranchName(e.target.value)} placeholder="Nueva sucursal" className="min-w-0 flex-1 rounded border bg-transparent p-2" /><button disabled={busy} className="rounded bg-teal-600 px-3 text-white">Crear sucursal</button></form>}
        <form onSubmit={transfer} className="space-y-3 rounded-xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-800"><h2 className="font-semibold">Transferencia entre sucursales</h2><label className="block text-sm">Destino<select required value={destinationId} onChange={e => setDestinationId(e.target.value)} className="mt-1 w-full rounded border bg-transparent p-2"><option value="">Selecciona sucursal</option>{branches.filter(b => b.activa !== false && b.id !== branchId).map(b => <option key={b.id} value={b.id}>{b.nombre}</option>)}</select></label><label className="block text-sm">Medicamento<select required value={productId} onChange={e => setProductId(e.target.value)} className="mt-1 w-full rounded border bg-transparent p-2">{products.map(p => <option key={p.id} value={p.id}>{p.nombre} · stock {p.stock}</option>)}</select></label><label className="block text-sm">Cantidad<input required type="number" min="1" max={products.find(p => p.id === productId)?.stock ?? 1} value={transferQuantity} onChange={e => setTransferQuantity(Number(e.target.value))} className="mt-1 w-full rounded border bg-transparent p-2" /></label><label className="block text-sm">Motivo<input required minLength={3} value={transferReason} onChange={e => setTransferReason(e.target.value)} className="mt-1 w-full rounded border bg-transparent p-2" /></label><button disabled={busy || !destinationId || !productId} className="w-full rounded bg-teal-600 p-2 text-white">Transferir stock</button></form>
        <section className="rounded-xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-800"><h2 className="mb-2 font-semibold">Proveedores</h2>{suppliers.map(supplier => <div key={supplier.id} className="flex justify-between border-b py-2 text-sm"><span>{supplier.nombre} · {supplier.activo === false ? 'Inactivo' : 'Activo'}</span><span className="flex gap-3"><button onClick={() => editSupplier(supplier)} className="text-teal-700 underline">Editar</button><button onClick={() => toggleSupplier(supplier)} className="text-teal-700 underline">{supplier.activo === false ? 'Reactivar' : 'Desactivar'}</button></span></div>)}{suppliers.length === 0 && <p className="text-sm text-gray-500">Agrega un proveedor para registrar recepciones.</p>}</section>
        {role === 'ADMIN' && <section className="rounded-xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-800"><h2 className="mb-2 font-semibold">Sucursales</h2>{branches.map(branch => <div key={branch.id} className="flex justify-between border-b py-2 text-sm"><span>{branch.nombre} · {branch.activa === false ? 'Inactiva' : 'Activa'}</span><button onClick={() => toggleBranch(branch)} className="text-teal-700 underline">{branch.activa === false ? 'Reactivar' : 'Desactivar'}</button></div>)}</section>}
        <div className="rounded-xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-800"><h2 className="mb-3 text-lg font-semibold">Lotes y alertas de vencimiento</h2><div className="max-h-52 space-y-2 overflow-auto">{lots.map(lot => { const expired = lot.fechaVencimiento < today; return <div key={lot.id} className="flex justify-between gap-2 border-b pb-2 text-sm"><span>{lot.medicamento.nombre} · {lot.codigo}<span className={`block text-xs ${expired ? 'text-red-600' : 'text-gray-500'}`}>{lot.sucursal.nombre} · {expired ? 'VENCIDO' : 'vence'} {lot.fechaVencimiento}</span></span><span className="flex items-center gap-2">{lot.cantidad} uds<button onClick={() => adjustLot(lot)} className="text-xs text-teal-700 underline">Ajustar stock</button><button onClick={() => updateLotExpiry(lot)} className="text-xs text-teal-700 underline">Editar vencimiento</button></span></div>})}{lots.length === 0 && <p className="text-sm text-gray-500">Todavía no hay lotes recibidos.</p>}</div></div>
      </div>
    </div>

    <section className="overflow-hidden rounded-xl border bg-white dark:border-gray-700 dark:bg-gray-800"><h2 className="p-5 text-lg font-semibold">Historial de compras recibidas</h2><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-gray-50 dark:bg-gray-700"><tr><th className="p-3">Fecha</th><th className="p-3">Proveedor</th><th className="p-3">Sucursal</th><th className="p-3">Productos</th></tr></thead><tbody>{purchases.map(p => <tr key={p.id} className="border-t dark:border-gray-700"><td className="p-3">{new Date(p.fecha).toLocaleDateString('es')}</td><td className="p-3">{p.proveedor.nombre}</td><td className="p-3">{p.sucursal.nombre}</td><td className="p-3">{p.items.map(item => `${item.medicamento.nombre} × ${item.cantidad} (lote ${item.lote.codigo})`).join(', ')}</td></tr>)}</tbody></table></div></section>
    <section className="overflow-hidden rounded-xl border bg-white dark:border-gray-700 dark:bg-gray-800"><h2 className="p-5 text-lg font-semibold">Historial de transferencias</h2><div className="divide-y px-5 dark:divide-gray-700">{transfers.map(item => <p key={item.id} className="py-3 text-sm">{new Date(item.fecha).toLocaleString('es')} · {item.origen.nombre} → {item.destino.nombre} · {item.items.map(line => `${line.medicamento.nombre} × ${line.cantidad}`).join(', ')} · {item.motivo}</p>)}{transfers.length === 0 && <p className="py-4 text-sm text-gray-500">No hay transferencias registradas.</p>}</div></section>
  </div>
}

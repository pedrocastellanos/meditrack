import { useCallback, useEffect, useState } from 'react'
import { api } from '@/utils/api'
import type { AuditoriaEntry } from '@/data/types'

export default function Auditoria() {
  const [entries, setEntries] = useState<AuditoriaEntry[]>([])
  const [error, setError] = useState<string | null>(null)
  const refresh = useCallback(async () => setEntries(await api.listarAuditoria()), [])
  useEffect(() => { void refresh().catch(e => setError(e instanceof Error ? e.message : 'No se pudo cargar la auditoría')) }, [refresh])
  return <section className="overflow-hidden rounded-xl border bg-white dark:border-gray-700 dark:bg-gray-800">
    {error && <p role="alert" className="p-4 text-sm text-red-600">{error}</p>}
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-gray-50 dark:bg-gray-700"><tr><th className="p-3">Fecha</th><th className="p-3">Usuario</th><th className="p-3">Acción</th><th className="p-3">Entidad</th><th className="p-3">Detalle</th><th className="p-3">IP</th></tr></thead><tbody>{entries.map(entry => <tr key={entry.id} className="border-t dark:border-gray-700"><td className="p-3">{new Date(entry.createdAt).toLocaleString('es')}</td><td className="p-3">{entry.usuarioId ?? 'sistema'}</td><td className="p-3">{entry.accion}</td><td className="p-3">{entry.entidad} {entry.entidadId}</td><td className="max-w-sm break-words p-3">{entry.detalle ?? '—'}</td><td className="p-3">{entry.ip ?? '—'}</td></tr>)}</tbody></table></div>
  </section>
}

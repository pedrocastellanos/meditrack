import type { Medicamento } from '@/data/types'

export function validarNombreUnico(nombre: string, medicamentos: Medicamento[], excludeId?: string): boolean {
  const nombreLower = nombre.toLowerCase().trim()
  return !medicamentos.some(m =>
    m.nombre.toLowerCase().trim() === nombreLower && m.id !== excludeId
  )
}

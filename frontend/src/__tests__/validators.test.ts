import { describe, it, expect } from 'vitest'
import { validarNombreUnico } from '@/utils/validators'
import type { Medicamento } from '@/data/types'
import { diasHastaFecha, fechaVencimientoFutura, medicamentoUpdateSchema, normalizarNombre } from '@meditrack/shared'

const mockMedicamentos: Medicamento[] = [
  {
    id: '1', nombre: 'Paracetamol', principioActivo: 'Paracetamol',
    categoria: 'Analgésicos', presentacion: 'Tabletas', laboratorio: 'Bayer',
    precioCompra: 1000, precioVenta: 2500, stock: 10, stockMinimo: 5,
    fechaVencimiento: '2027-12-31', lote: 'LOT-001', requiereReceta: false,
    ubicacion: 'A1', notas: '', fechaRegistro: '2024-01-01', historialMovimientos: [],
    estadoStock: 'normal', estadoVencimiento: 'vigente', diasParaVencer: 200
  }
]

describe('validarNombreUnico', () => {
  it('retorna false si el nombre ya existe', () => {
    expect(validarNombreUnico('Paracetamol', mockMedicamentos)).toBe(false)
  })

  it('retorna true si el nombre es nuevo', () => {
    expect(validarNombreUnico('Ibuprofeno', mockMedicamentos)).toBe(true)
  })

  it('es case insensitive', () => {
    expect(validarNombreUnico('paracetamol', mockMedicamentos)).toBe(false)
    expect(validarNombreUnico('PARACETAMOL', mockMedicamentos)).toBe(false)
  })

  it('ignora el medicamento con el excludeId', () => {
    expect(validarNombreUnico('Paracetamol', mockMedicamentos, '1')).toBe(true)
  })
})

describe('validaciones compartidas', () => {
  it('usa el día local y cuenta como cero días si vence hoy', () => {
    const hoy = new Date(2025, 5, 1, 12, 0, 0)
    expect(diasHastaFecha('2025-06-01', hoy)).toBe(0)
    expect(fechaVencimientoFutura('2025-06-01', hoy)).toBe(false)
    expect(fechaVencimientoFutura('2025-06-02', hoy)).toBe(true)
  })

  it('no agrega defaults al parsear una actualización vacía', () => {
    expect(medicamentoUpdateSchema.parse({})).toEqual({})
  })

  it('normaliza identidad sin distinguir mayúsculas ni formas Unicode', () => {
    expect(normalizarNombre('  PARACETAMOL  ')).toBe(normalizarNombre('paracetamol'))
    expect(normalizarNombre('Cafe\u0301')).toBe(normalizarNombre('Café'))
  })
})

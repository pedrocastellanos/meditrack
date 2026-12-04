import { afterEach, describe, expect, it, vi } from 'vitest'
import { calcularEstadoPorLotes, calcularEstadoStock, rangoVencimientos } from './inventoryStates.js'

describe('estados del inventario', () => {
  afterEach(() => vi.useRealTimers())

  it('calcula stock normal, bajo y agotado con una regla única', () => {
    expect(calcularEstadoStock(0, 5)).toBe('agotado')
    expect(calcularEstadoStock(4, 5)).toBe('bajo')
    expect(calcularEstadoStock(5, 5)).toBe('normal')
  })

  it('trata como próximo el lote que vence hoy y prioriza lotes vencidos', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2025, 5, 1, 12))
    expect(calcularEstadoPorLotes('2025-06-01', [])).toEqual({
      estadoVencimiento: 'próximo a vencer', diasParaVencer: 0
    })
    expect(calcularEstadoPorLotes('2025-06-01', [
      { cantidad: 1, fechaVencimiento: '2025-05-31' },
      { cantidad: 2, fechaVencimiento: '2025-07-01' }
    ]).estadoVencimiento).toBe('vencido')
  })

  it('comparte el rango local de vencimiento entre alertas y dashboard', () => {
    expect(rangoVencimientos(new Date(2025, 5, 1, 12))).toEqual({
      today: '2025-06-01',
      soon: '2025-07-01'
    })
  })
})

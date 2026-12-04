import { describe, expect, it } from 'vitest'
import { allocateFefo, calculateSale, enforceCashierDiscount, validatePayments } from './rules.js'

describe('reglas de venta POS', () => {
  it('calcula subtotal, descuento e impuesto con redondeo monetario', () => {
    expect(calculateSale(100, 10, 5)).toEqual({ subtotal: 100, descuento: 10, impuesto: 4.5, total: 94.5 })
  })

  it('rechaza descuentos superiores al máximo del cajero, pero permite los del administrador', () => {
    expect(() => enforceCashierDiscount('CAJERO', 10)).not.toThrow()
    expect(() => enforceCashierDiscount('CAJERO', 10.01)).toThrow('descuento máximo')
    expect(() => enforceCashierDiscount('ADMIN', 50)).not.toThrow()
  })

  it('requiere pagos válidos que cubran exactamente el total', () => {
    expect(validatePayments(25, [{ metodo: 'EFECTIVO', monto: 10 }, { metodo: 'TARJETA', monto: 15 }])).toBe(25)
    expect(() => validatePayments(25, [{ metodo: 'EFECTIVO', monto: 24.99 }])).toThrow('coincidir')
  })

  it('descuenta primero los lotes que vencen antes y excluye lotes vencidos', () => {
    const lots = [
      { id: 'later', cantidad: 10, fechaVencimiento: '2027-05-01' },
      { id: 'expired', cantidad: 10, fechaVencimiento: '2025-01-01' },
      { id: 'first', cantidad: 2, fechaVencimiento: '2027-01-01' }
    ]
    expect(allocateFefo(lots, 4, '2026-01-01')).toEqual([{ lotId: 'first', quantity: 2 }, { lotId: 'later', quantity: 2 }])
    expect(() => allocateFefo(lots, 13, '2026-01-01')).toThrow('suficientes unidades vigentes')
  })
})

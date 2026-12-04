import { describe, expect, it } from 'vitest'
import { moneyToCents, moneyToUnits } from './moneyStorage.js'

describe('Prisma money storage conversion', () => {
  it('stores every modeled monetary value as rounded integer cents', () => {
    expect(moneyToCents({
      precioCompra: 1.005,
      total: 12.34,
      items: [{ precioUnitario: 0.1, cantidad: 3 }],
      stock: 8
    })).toEqual({
      precioCompra: 101,
      total: 1234,
      items: [{ precioUnitario: 10, cantidad: 3 }],
      stock: 8
    })
  })

  it('converts Prisma numeric write operators and results without touching quantities', () => {
    expect(moneyToCents({ precioVenta: { increment: 2.5 }, stock: { increment: 1 } })).toEqual({
      precioVenta: { increment: 250 },
      stock: { increment: 1 }
    })
    expect(moneyToUnits({ total: 1234, cantidad: 3, legacyTotal: 12.34 })).toEqual({ total: 12.34, cantidad: 3 })
  })
})

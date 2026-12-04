import { describe, expect, it } from 'vitest'
import { hasPermission } from './roles.js'

describe('autorización por rol', () => {
  it('permite al cajero vender y operar caja sin administrar inventario', () => {
    expect(hasPermission('CAJERO', 'sales:create')).toBe(true)
    expect(hasPermission('CAJERO', 'cash:manage-own')).toBe(true)
    expect(hasPermission('CAJERO', 'inventory:adjust')).toBe(false)
    expect(hasPermission('CAJERO', 'users:manage')).toBe(false)
  })

  it('permite al almacenero registrar existencias, sin acceso administrativo', () => {
    expect(hasPermission('ALMACENERO', 'inventory:receive')).toBe(true)
    expect(hasPermission('ALMACENERO', 'inventory:transfer')).toBe(true)
    expect(hasPermission('ALMACENERO', 'lots:manage')).toBe(true)
    expect(hasPermission('ALMACENERO', 'sales:create')).toBe(false)
    expect(hasPermission('ALMACENERO', 'users:manage')).toBe(false)
  })

  it('reserva la administración y rechaza roles desconocidos', () => {
    expect(hasPermission('ADMIN', 'users:manage')).toBe(true)
    expect(hasPermission('DESCONOCIDO', 'inventory:read')).toBe(false)
  })
})

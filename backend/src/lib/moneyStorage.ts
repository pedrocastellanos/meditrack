const moneyFields = new Set([
  'precioCompra', 'precioVenta', 'costoUnitario', 'total', 'subtotal', 'descuento', 'impuesto',
  'precioUnitario', 'monto', 'apertura', 'cierreDeclarado', 'cierreEsperado'
])

function mapMoney(value: unknown, direction: 'toCents' | 'toUnits', parentKey?: string): unknown {
  if (typeof value === 'number' && parentKey && moneyFields.has(parentKey)) {
    return direction === 'toCents' ? Math.round((value + Number.EPSILON) * 100) : value / 100
  }
  if (Array.isArray(value)) return value.map(item => mapMoney(item, direction, parentKey))
  if (!value || typeof value !== 'object' || value instanceof Date) return value
  if (parentKey && moneyFields.has(parentKey)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, mapMoney(child, direction, parentKey)])
    )
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => direction !== 'toUnits' || !key.startsWith('legacy'))
      .map(([key, child]) => [key, mapMoney(child, direction, key)])
  )
}

export const moneyToCents = (value: unknown) => mapMoney(value, 'toCents')
export const moneyToUnits = (value: unknown) => mapMoney(value, 'toUnits')

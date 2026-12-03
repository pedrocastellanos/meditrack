export type PaymentMethod = 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA'

export function money(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function calculateSale(subtotal: number, discountPercent: number, taxPercent = 0) {
  if (!Number.isFinite(subtotal) || subtotal <= 0) throw Object.assign(new Error('La venta debe tener un subtotal positivo'), { status: 400 })
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) throw Object.assign(new Error('Descuento inválido'), { status: 400 })
  if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) throw Object.assign(new Error('Impuesto inválido'), { status: 400 })
  const descuento = money(subtotal * discountPercent / 100)
  const impuesto = money((subtotal - descuento) * taxPercent / 100)
  return { subtotal: money(subtotal), descuento, impuesto, total: money(subtotal - descuento + impuesto) }
}

export function validatePayments(total: number, payments: { metodo: PaymentMethod; monto: number }[]) {
  if (!payments.length || payments.some(p => !Number.isFinite(p.monto) || p.monto <= 0)) throw Object.assign(new Error('Registra al menos un pago válido'), { status: 400 })
  const paid = money(payments.reduce((sum, p) => sum + p.monto, 0))
  if (paid !== money(total)) throw Object.assign(new Error('La suma de los pagos debe coincidir con el total'), { status: 400 })
  return paid
}

export function enforceCashierDiscount(role: string, discountPercent: number, limit = 10) {
  if (role === 'CAJERO' && discountPercent > limit) throw Object.assign(new Error(`El descuento máximo para cajero es ${limit}%`), { status: 403 })
}

export function allocateFefo<T extends { id: string; cantidad: number; fechaVencimiento: string }>(lots: T[], quantity: number, today = new Date().toISOString().slice(0, 10)) {
  let remaining = quantity
  const allocation: { lotId: string; quantity: number }[] = []
  for (const lot of [...lots].filter(l => l.cantidad > 0 && l.fechaVencimiento >= today).sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))) {
    if (!remaining) break
    const count = Math.min(remaining, lot.cantidad)
    allocation.push({ lotId: lot.id, quantity: count })
    remaining -= count
  }
  if (remaining) throw Object.assign(new Error('No hay suficientes unidades vigentes por lote'), { status: 422 })
  return allocation
}

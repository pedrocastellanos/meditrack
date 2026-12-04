let currencyCode = 'CUP'

export const getCurrencyCode = () => currencyCode

export const setCurrencyCode = (currency: string) => {
  try { new Intl.NumberFormat('es', { style: 'currency', currency }); currencyCode = currency }
  catch { currencyCode = 'CUP' }
}

export const formatCurrency = (value: number): string =>
  new Intl.NumberFormat('es', { style: 'currency', currency: currencyCode, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value)

export const formatDate = (date: string): string => {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? (() => { const [year, month, day] = date.split('-').map(Number); return new Date(year, month - 1, day) })()
    : new Date(date)
  return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(parsed)
}

export const formatDateTime = (date: string): string =>
  new Intl.DateTimeFormat('es-ES', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  }).format(new Date(date))

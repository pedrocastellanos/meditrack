import { describe, expect, it } from 'vitest'
import { escaparCSV } from '@/utils/escaparCsV'

describe('escaparCSV', () => {
  it.each(['=1+1', '+cmd', '-1+2', '@SUM(A1:A2)', '\t=1+1', '\r=1+1', '  =1+1'])(
    'neutraliza prefijos interpretables como fórmulas: %j',
    value => {
      const escaped = escaparCSV(value)
      expect(escaped.startsWith(`'${value}`) || escaped.startsWith(`"'${value}`)).toBe(true)
    }
  )

  it('sigue escapando separadores, comillas y saltos de línea', () => {
    expect(escaparCSV('nombre; "especial"')).toBe('"nombre; ""especial"""')
    expect(escaparCSV('dos\nlíneas')).toBe('"dos\nlíneas"')
  })
})

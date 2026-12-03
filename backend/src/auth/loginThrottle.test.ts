import { beforeEach, describe, expect, it } from 'vitest'
import { isLoginBlocked, recordLoginFailure, resetLoginFailures } from './loginThrottle.js'

describe('limitador de intentos de inicio de sesión', () => {
  beforeEach(() => resetLoginFailures('127.0.0.1'))

  it('bloquea tras cinco fallos durante la ventana configurada', () => {
    for (let i = 0; i < 4; i++) recordLoginFailure('127.0.0.1', 1_000)
    expect(isLoginBlocked('127.0.0.1', 1_001)).toBe(false)
    recordLoginFailure('127.0.0.1', 1_002)
    expect(isLoginBlocked('127.0.0.1', 1_003)).toBe(true)
    expect(isLoginBlocked('127.0.0.1', 901_003)).toBe(false)
  })

  it('reinicia los fallos después de autenticarse', () => {
    for (let i = 0; i < 5; i++) recordLoginFailure('127.0.0.1')
    expect(isLoginBlocked('127.0.0.1')).toBe(true)
    resetLoginFailures('127.0.0.1')
    expect(isLoginBlocked('127.0.0.1')).toBe(false)
  })
})

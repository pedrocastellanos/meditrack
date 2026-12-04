import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/store/authStore'

const authApi = vi.hoisted(() => ({
  session: vi.fn(),
  login: vi.fn(),
  logout: vi.fn()
}))

vi.mock('@/utils/api', () => ({ api: authApi }))

const user = { id: 'user-1', nombre: 'Cajera', email: 'cashier@example.test', rol: 'CAJERO' as const, sucursalId: 'branch-1' }

describe('sesión de usuario', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.setState({ usuario: null, verificando: false, error: null })
  })

  it('restaura la sesión existente desde la cookie HTTP-only del servidor', async () => {
    authApi.session.mockResolvedValue({ user })
    await useAuthStore.getState().verificarSesion()
    expect(useAuthStore.getState().usuario).toEqual(user)
    expect(useAuthStore.getState().verificando).toBe(false)
  })

  it('guarda usuario y rol tras autenticar y propaga errores de credenciales', async () => {
    authApi.login.mockResolvedValue({ user })
    await useAuthStore.getState().iniciarSesion(user.email, 'una-clave-segura')
    expect(useAuthStore.getState().usuario?.rol).toBe('CAJERO')

    authApi.login.mockRejectedValue(new Error('Correo o contraseña incorrectos'))
    await expect(useAuthStore.getState().iniciarSesion(user.email, 'incorrecta')).rejects.toThrow('Correo o contraseña incorrectos')
    expect(useAuthStore.getState().error).toBe('Correo o contraseña incorrectos')
  })

  it('borra el estado local aunque falle el endpoint de cierre de sesión', async () => {
    useAuthStore.setState({ usuario: user })
    authApi.logout.mockRejectedValue(new Error('Sesión expirada'))
    await expect(useAuthStore.getState().cerrarSesion()).rejects.toThrow('Sesión expirada')
    expect(useAuthStore.getState().usuario).toBeNull()
  })
})

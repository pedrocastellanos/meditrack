import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import request from 'supertest'
import { prisma } from '../lib/prisma.js'
import { app } from '../app.js'
import { hashSessionToken, SESSION_COOKIE } from '../middleware/auth.js'

const token = 'integration-test-session-token'
let cookie = ''
let medicineId = ''

async function clearDatabase() {
  await prisma.movimiento.deleteMany()
  await prisma.stockSucursal.deleteMany()
  await prisma.lote.deleteMany()
  await prisma.sesion.deleteMany()
  await prisma.auditoria.deleteMany()
  await prisma.medicamento.deleteMany()
  await prisma.usuario.deleteMany()
  await prisma.sucursal.deleteMany()
}

async function createMedicine(overrides: Partial<Prisma.MedicamentoUncheckedCreateInput> = {}) {
  const id = `test-med-${randomUUID()}`
  return prisma.medicamento.create({
    data: {
      id,
      nombre: 'Medicamento de prueba',
      nombreNormalizado: 'medicamento de prueba',
      principioActivo: 'Principio activo',
      categoria: 'Pruebas',
      presentacion: 'Tabletas',
      presentacionNormalizada: 'tabletas',
      laboratorio: 'Laboratorio',
      laboratorioNormalizado: 'laboratorio',
      precioCompra: 1.25,
      precioVenta: 2.5,
      stock: 5,
      stockMinimo: 2,
      fechaVencimiento: '2099-01-01',
      lote: 'TEST-001',
      requiereReceta: false,
      ubicacion: 'A1',
      notas: '',
      fechaRegistro: new Date(),
      ...overrides
    }
  })
}

beforeEach(async () => {
  await clearDatabase()
  const branch = await prisma.sucursal.create({ data: { id: 'test-branch', nombre: 'Sucursal Principal' } })
  const user = await prisma.usuario.create({
    data: { id: 'test-admin', nombre: 'Admin de pruebas', email: 'admin@test.invalid', passwordHash: 'unused', rol: 'ADMIN' }
  })
  await prisma.sesion.create({
    data: { tokenHash: hashSessionToken(token), usuarioId: user.id, expiraEn: new Date(Date.now() + 60_000) }
  })
  const medicine = await createMedicine()
  medicineId = medicine.id
  await prisma.stockSucursal.create({
    data: { medicamentoId: medicine.id, sucursalId: branch.id, cantidad: medicine.stock }
  })
  cookie = `${SESSION_COOKIE}=${token}`
})

afterAll(async () => {
  await clearDatabase()
  await prisma.$disconnect()
})

describe('API de inventario', () => {
  it('requiere sesión para acceder a los recursos del inventario', async () => {
    const response = await request(app).get('/api/medicamentos')
    expect(response.status).toBe(401)
    expect(response.body.codigo).toBe('UNAUTHENTICATED')
  })

  it('emite cabeceras de seguridad y registra el actor de cada movimiento', async () => {
    const headers = await request(app).get('/api/health')
    expect(headers.headers['x-content-type-options']).toBe('nosniff')
    expect(headers.headers['x-frame-options']).toBe('DENY')
    expect(headers.headers['content-security-policy']).toBeTruthy()

    const response = await request(app)
      .post(`/api/medicamentos/${medicineId}/movimientos`)
      .set('Cookie', cookie)
      .send({ tipo: 'entrada', cantidad: 1, motivo: 'Compra a proveedor' })
    expect(response.status).toBe(201)
    expect(response.body.usuarioId).toBe('test-admin')
  })

  it('no permite borrar medicamentos a un rol sin permiso y conserva el registro', async () => {
    const cashier = await prisma.usuario.create({
      data: { id: 'test-cashier', nombre: 'Cajero de pruebas', email: 'cashier@test.invalid', passwordHash: 'unused', rol: 'CAJERO' }
    })
    const cashierToken = 'integration-test-cashier-token'
    await prisma.sesion.create({
      data: { tokenHash: hashSessionToken(cashierToken), usuarioId: cashier.id, expiraEn: new Date(Date.now() + 60_000) }
    })

    const response = await request(app)
      .delete(`/api/medicamentos/${medicineId}`)
      .set('Cookie', `${SESSION_COOKIE}=${cashierToken}`)

    expect(response.status).toBe(403)
    expect(await prisma.medicamento.findUnique({ where: { id: medicineId } })).not.toBeNull()
  })

  it('expone el estado real de conectividad con PostgreSQL', async () => {
    const response = await request(app).get('/api/health')
    expect(response.status).toBe(200)
    expect(response.body).toEqual({ status: 'ok', database: 'ok' })
  })

  it('filtra alertas en el servicio y devuelve los estados calculados por el servidor', async () => {
    await prisma.medicamento.update({
      where: { id: medicineId },
      data: { stock: 1, stockMinimo: 2 }
    })
    const response = await request(app).get('/api/alertas').set('Cookie', cookie)

    expect(response.status).toBe(200)
    expect(Object.keys(response.body).sort()).toEqual(['agotados', 'proximosVencer', 'stockBajo', 'vencidos'])
    expect(response.body.stockBajo).toEqual([
      expect.objectContaining({ id: medicineId, estadoStock: 'bajo', estadoVencimiento: 'vigente' })
    ])
    expect(response.body.agotados).toEqual([])
  })

  it('obtiene agregados del dashboard sin devolver filas de inventario', async () => {
    const response = await request(app).get('/api/dashboard').set('Cookie', cookie)

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      totalMedicamentos: 1,
      totalUnidades: 5,
      valorCompra: 6.25,
      valorVenta: 12.5
    })
    expect(response.body).not.toHaveProperty('medicamentos')
  })

  it('rechaza una salida mayor al stock con 422 y el contrato de error', async () => {
    const response = await request(app)
      .post(`/api/medicamentos/${medicineId}/movimientos`)
      .set('Cookie', cookie)
      .send({ tipo: 'salida', cantidad: 6, motivo: 'Venta' })

    expect(response.status).toBe(422)
    expect(response.body).toMatchObject({
      codigo: 'BUSINESS_RULE',
      mensaje: 'Stock insuficiente',
      detalles: []
    })
  })

  it('responde 409 al crear un medicamento duplicado', async () => {
    const input = {
      nombre: 'Duplicado de prueba',
      principioActivo: 'Principio',
      categoria: 'Pruebas',
      presentacion: 'Tabletas',
      laboratorio: 'Lab',
      precioCompra: 1,
      precioVenta: 2,
      stock: 0,
      stockMinimo: 1,
      fechaVencimiento: '2099-01-01',
      lote: 'DUP-001',
      requiereReceta: false,
      ubicacion: '',
      notas: ''
    }
    const first = await request(app).post('/api/medicamentos').set('Cookie', cookie).send(input)
    const second = await request(app).post('/api/medicamentos').set('Cookie', cookie).send({ ...input, lote: 'DUP-002' })

    expect(first.status).toBe(201)
    expect(second.status).toBe(409)
    expect(second.body).toMatchObject({ codigo: 'UNIQUE_CONSTRAINT', detalles: [] })
  })

  it('acepta un PUT parcial sin exigir los campos omitidos', async () => {
    const response = await request(app)
      .put(`/api/medicamentos/${medicineId}`)
      .set('Cookie', cookie)
      .send({ notas: 'Nota parcial' })

    expect(response.status).toBe(200)
    expect(response.body.notas).toBe('Nota parcial')
    expect(response.body.nombre).toBe('Medicamento de prueba')
    expect(response.body.precioVenta).toBe(2.5)
  })

  it('normaliza JSON mal formado en una respuesta 400', async () => {
    const response = await request(app)
      .post('/api/medicamentos')
      .set('Cookie', cookie)
      .set('Content-Type', 'application/json')
      .send('{"nombre":')

    expect(response.status).toBe(400)
    expect(response.body).toMatchObject({
      codigo: 'INVALID_JSON',
      mensaje: 'El JSON enviado no es válido',
      detalles: []
    })
  })

  it('rechaza fechas ISO imposibles con detalles de validación', async () => {
    const response = await request(app)
      .post('/api/medicamentos')
      .set('Cookie', cookie)
      .send({
        nombre: 'Fecha imposible',
        principioActivo: 'Principio',
        categoria: 'Pruebas',
        presentacion: 'Tabletas',
        laboratorio: 'Lab',
        precioCompra: 1,
        precioVenta: 2,
        stock: 0,
        stockMinimo: 1,
        fechaVencimiento: '2099-02-30',
        lote: 'DATE-001',
        requiereReceta: false,
        ubicacion: '',
        notas: ''
      })

    expect(response.status).toBe(400)
    expect(response.body.codigo).toBe('VALIDATION_ERROR')
    expect(response.body.detalles).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: ['fechaVencimiento'] })
    ]))
  })

  it('impide actualizar la fecha de vencimiento a una fecha pasada', async () => {
    const response = await request(app)
      .put(`/api/medicamentos/${medicineId}`)
      .set('Cookie', cookie)
      .send({ fechaVencimiento: '2000-01-01' })

    expect(response.status).toBe(400)
    expect(response.body.mensaje).toBe('La fecha de vencimiento debe ser futura')
  })
})

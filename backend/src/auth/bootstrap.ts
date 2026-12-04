import bcrypt from 'bcryptjs'
import { prisma } from '../lib/prisma.js'

export async function bootstrapAdmin() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD
  if (!email || !password) {
    if (process.env.NODE_ENV === 'production' && await prisma.usuario.count() === 0) {
      throw new Error('Configura BOOTSTRAP_ADMIN_EMAIL y BOOTSTRAP_ADMIN_PASSWORD para crear el primer administrador')
    }
    console.warn('No se configuró BOOTSTRAP_ADMIN_EMAIL/PASSWORD; cree el administrador antes de operar el sistema.')
    return
  }
  if (password.length < 12) throw new Error('BOOTSTRAP_ADMIN_PASSWORD debe tener al menos 12 caracteres')
  const exists = await prisma.usuario.findUnique({ where: { email } })
  if (exists) return
  await prisma.usuario.create({ data: {
    nombre: process.env.BOOTSTRAP_ADMIN_NAME?.trim() || 'Administrador general',
    email, passwordHash: await bcrypt.hash(password, 12), rol: 'ADMIN'
  } })
  console.info(`Cuenta administradora inicial creada: ${email}`)
}

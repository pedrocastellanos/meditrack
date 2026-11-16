import { prisma } from '../lib/prisma.js'

export function audit(usuarioId: string | undefined, accion: string, entidad: string, entidadId?: string, detalle?: string, ip?: string) {
  return prisma.auditoria.create({ data: { usuarioId, accion, entidad, entidadId, detalle, ip } })
}

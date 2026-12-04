import { Router } from 'express'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { audit } from '../auth/audit.js'
import { requirePermission } from '../middleware/auth.js'
import { backupDirectory, createDatabaseBackup, listBackups } from '../admin/backups.js'

export const adminRouter = Router()
adminRouter.get('/backups', requirePermission('users:manage'), async (_req, res) => {
  res.json(await listBackups())
})

adminRouter.post('/backups', requirePermission('users:manage'), async (req, res) => {
  const backup = await createDatabaseBackup()
  await audit((res.locals.user as { id: string }).id, 'BACKUP', 'BaseDatos', backup.name, undefined, req.ip)
  res.status(201).json({ nombre: backup.name, bytes: backup.size, creadoEn: new Date().toISOString() })
})

adminRouter.get('/backups/:name', requirePermission('users:manage'), async (req, res) => {
  const name = String(req.params.name)
  if (path.basename(name) !== name || !/^meditrack-\d{8}T\d{6}Z-[a-f0-9-]+\.dump$/.test(name)) { res.status(400).json({ error: 'Nombre de respaldo inválido' }); return }
  const filePath = path.join(backupDirectory(), name)
  try { await stat(filePath) } catch { res.status(404).json({ error: 'Respaldo no encontrado' }); return }
  res.download(filePath, name)
})

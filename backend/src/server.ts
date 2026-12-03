import 'dotenv/config'
import { app } from './app.js'
import { prisma } from './lib/prisma.js'
import { bootstrapAdmin } from './auth/bootstrap.js'
import { ensureDefaultBranch } from './branches/default.js'
import { createSqliteBackup } from './admin/backups.js'

const port = Number(process.env.PORT ?? 3000)
await bootstrapAdmin()
await ensureDefaultBranch()
const backupIntervalHours = Number(process.env.BACKUP_INTERVAL_HOURS ?? 24)
if (backupIntervalHours > 0) {
  await createSqliteBackup().catch(error => console.warn('No se pudo crear el respaldo inicial:', error))
}
const server = app.listen(port, () => console.info(`MediTrack API escuchando en http://localhost:${port}`))
const backupTimer = backupIntervalHours > 0 ? setInterval(() => { void createSqliteBackup().catch(error => console.error('Falló el respaldo programado:', error)) }, backupIntervalHours * 60 * 60 * 1000) : undefined

const shutdown = () => server.close(async () => { if (backupTimer) clearInterval(backupTimer); await prisma.$disconnect(); process.exit(0) })
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

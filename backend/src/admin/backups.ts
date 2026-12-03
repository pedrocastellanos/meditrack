import { mkdir, readdir, stat, unlink } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { prisma } from '../lib/prisma.js'

const BACKUP_PATTERN = /^meditrack-\d{8}T\d{6}Z-[a-f0-9-]+\.db$/

export function backupDirectory() { return path.resolve(process.env.BACKUP_DIR || './backups') }

export async function listBackups() {
  const dir = backupDirectory()
  await mkdir(dir, { recursive: true })
  const files = (await readdir(dir)).filter(file => BACKUP_PATTERN.test(file))
  const result = await Promise.all(files.map(async name => ({ name, size: (await stat(path.join(dir, name))).size })))
  return result.sort((a, b) => b.name.localeCompare(a.name))
}

export async function createSqliteBackup() {
  const dir = backupDirectory()
  await mkdir(dir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  const name = `meditrack-${stamp}-${randomUUID()}.db`
  const filePath = path.join(dir, name)
  const escapedPath = filePath.replaceAll("'", "''")
  await prisma.$executeRawUnsafe(`VACUUM INTO '${escapedPath}'`)
  const backups = (await readdir(dir)).filter(file => BACKUP_PATTERN.test(file)).sort().reverse()
  for (const stale of backups.slice(10)) await unlink(path.join(dir, stale))
  return { name, size: (await stat(filePath)).size }
}

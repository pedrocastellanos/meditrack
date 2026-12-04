import { mkdir, readdir, stat, unlink } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { prisma } from '../lib/prisma.js'

const execFileAsync = promisify(execFile)
const BACKUP_PATTERN = /^meditrack-\d{8}T\d{6}Z-[a-f0-9-]+\.dump$/

export function backupDirectory() { return path.resolve(process.env.BACKUP_DIR || './backups') }

export async function listBackups() {
  const dir = backupDirectory()
  await mkdir(dir, { recursive: true })
  const files = (await readdir(dir)).filter(file => BACKUP_PATTERN.test(file))
  const result = await Promise.all(files.map(async name => ({ name, size: (await stat(path.join(dir, name))).size })))
  return result.sort((a, b) => b.name.localeCompare(a.name))
}

export async function createDatabaseBackup() {
  const dir = backupDirectory()
  await mkdir(dir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  const name = `meditrack-${stamp}-${randomUUID()}.dump`
  const filePath = path.join(dir, name)
  const connection = new URL(process.env.DATABASE_URL ?? '')
  const environment = { ...process.env }
  if (connection.password) environment.PGPASSWORD = decodeURIComponent(connection.password)
  const sslMode = connection.searchParams.get('sslmode')
  if (sslMode) environment.PGSSLMODE = sslMode
  const rootCertificate = connection.searchParams.get('sslrootcert')
  if (rootCertificate) environment.PGSSLROOTCERT = rootCertificate
  try {
    await execFileAsync('pg_dump', [
      '--format=custom',
      '--no-owner',
      '--no-acl',
      '--file', filePath,
      '--host', connection.hostname,
      '--port', connection.port || '5432',
      '--username', decodeURIComponent(connection.username),
      '--dbname', decodeURIComponent(connection.pathname.slice(1))
    ], { env: environment })
  } catch (error) {
    await unlink(filePath).catch(() => {})
    throw error
  }
  const backups = (await readdir(dir)).filter(file => BACKUP_PATTERN.test(file)).sort().reverse()
  for (const stale of backups.slice(10)) await unlink(path.join(dir, stale))
  return { name, size: (await stat(filePath)).size }
}

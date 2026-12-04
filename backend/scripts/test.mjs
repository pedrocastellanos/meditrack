import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from 'dotenv'

const backendDir = resolve(fileURLToPath(new URL('..', import.meta.url)))
config({ path: resolve(backendDir, '../.env') })
const databaseUrl = process.env.TEST_DATABASE_URL ??
  'postgresql://meditrack_test:test-only-password@127.0.0.1:55432/meditrack_test?schema=public'
const parsedDatabaseUrl = new URL(databaseUrl)
if (parsedDatabaseUrl.protocol !== 'postgresql:' || !parsedDatabaseUrl.pathname.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL debe apuntar a una base PostgreSQL cuyo nombre termine en _test')
}
const env = { ...process.env, NODE_ENV: 'test', DATABASE_URL: databaseUrl }
const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'

function run(args) {
  const result = spawnSync(command, args, {
    cwd: backendDir,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32'
  })
  if (result.error) throw result.error
  return result.status ?? 1
}

try {
  const migrationStatus = run(['exec', 'prisma', 'migrate', 'deploy'])
  if (migrationStatus !== 0) process.exitCode = migrationStatus
  else process.exitCode = run(['exec', 'vitest', 'run'])
} catch (error) {
  console.error('No se pudo iniciar la suite backend. Inicia el servicio PostgreSQL de pruebas o define TEST_DATABASE_URL.')
  throw error
}

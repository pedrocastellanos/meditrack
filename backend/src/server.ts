import 'dotenv/config'
import { app } from './app.js'
import { prisma } from './lib/prisma.js'
import { bootstrapAdmin } from './auth/bootstrap.js'
import { ensureDefaultBranch } from './branches/default.js'

const port = Number(process.env.PORT ?? 3000)
await bootstrapAdmin()
await ensureDefaultBranch()
const server = app.listen(port, () => console.info(`MediTrack API escuchando en http://localhost:${port}`))

const shutdown = () => server.close(async () => { await prisma.$disconnect(); process.exit(0) })
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

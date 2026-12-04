import { PrismaClient } from '@prisma/client'
import { moneyToCents, moneyToUnits } from './moneyStorage.js'

const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createPrisma> }

function createPrisma() {
  return new PrismaClient().$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          const result = await query(moneyToCents(args) as typeof args)
          return moneyToUnits(result)
        }
      }
    }
  })
}

export const prisma = globalForPrisma.prisma ?? createPrisma()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

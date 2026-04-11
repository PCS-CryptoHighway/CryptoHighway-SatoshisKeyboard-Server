import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

export async function memoryCoreSeed() {
  const memoryCores = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'memoryCore.seed.json'), 'utf-8'));
  const poolBalances = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'memoryCore-pool-balance.seed.json'), 'utf-8'),
  );
  const distributions = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'memoryCore-distribution.seed.json'), 'utf-8'),
  );

  for (const memoryCore of memoryCores) {
    await prisma.memoryCore.upsert({
      where: { id: memoryCore.id },
      update: {},
      create: {
        id: memoryCore.id,
        userId: memoryCore.userId,
        mode: memoryCore.mode ?? 'CROSS',
        distributionType: memoryCore.distributionType ?? 'MANUAL',
      },
    });
  }

  for (const balance of poolBalances) {
    await prisma.memoryCorePoolBalance.upsert({
      where: {
        memoryCoreId_pool: {
          memoryCoreId: balance.memoryCoreId,
          pool: balance.pool,
        },
      },
      update: {},
      create: { ...balance },
    });
  }

  for (const distribution of distributions) {
    await prisma.memoryCoreDistribution.upsert({
      where: {
        memoryCoreId_pool: {
          memoryCoreId: distribution.memoryCoreId,
          pool: distribution.pool,
        },
      },
      update: {},
      create: { ...distribution },
    });
  }
}

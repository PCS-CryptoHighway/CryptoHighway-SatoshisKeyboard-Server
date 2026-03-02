import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

export async function walletSeed() {
  const wallets = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'wallet.seed.json'), 'utf-8'));
  const poolBalances = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'wallet-pool-balance.seed.json'), 'utf-8'),
  );
  const distributions = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'wallet-distribution.seed.json'), 'utf-8'),
  );

  for (const wallet of wallets) {
    await prisma.wallet.upsert({
      where: { id: wallet.id },
      update: {},
      create: {
        id: wallet.id,
        userId: wallet.userId,
        mode: wallet.mode ?? 'CROSS',
        distributionType: wallet.distributionType ?? 'MANUAL',
      },
    });
  }

  for (const balance of poolBalances) {
    await prisma.walletPoolBalance.upsert({
      where: {
        walletId_pool: {
          walletId: balance.walletId,
          pool: balance.pool,
        },
      },
      update: {},
      create: { ...balance },
    });
  }

  for (const distribution of distributions) {
    await prisma.walletDistribution.upsert({
      where: {
        walletId_pool: {
          walletId: distribution.walletId,
          pool: distribution.pool,
        },
      },
      update: {},
      create: { ...distribution },
    });
  }
}

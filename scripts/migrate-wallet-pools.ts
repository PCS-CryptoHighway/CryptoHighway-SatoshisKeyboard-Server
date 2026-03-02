import { Prisma, WalletDistributionType, WalletMode, WalletPool } from '@prisma/client';
import prisma from '../src/core/config/db';

const ALL_POOLS: WalletPool[] = ['MAIN', 'ACTIVITY', 'TERMINAL', 'MARKET'];

const DRY_RUN = process.env.DRY_RUN === 'true';

function toDecimal(value: Prisma.Decimal | number | string): Prisma.Decimal {
  return value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);
}

function normalizeDistribution(
  rows: Array<{ pool: WalletPool; percentage: number }>,
): Record<WalletPool, number> {
  const base: Record<WalletPool, number> = {
    MAIN: 100,
    ACTIVITY: 0,
    TERMINAL: 0,
    MARKET: 0,
  };

  if (!rows.length) return base;

  for (const row of rows) {
    if (row.percentage < 0) continue;
    base[row.pool] = Math.floor(row.percentage);
  }

  const sum = ALL_POOLS.reduce((acc, p) => acc + base[p], 0);
  if (sum === 100) return base;

  if (sum <= 0) {
    return { MAIN: 100, ACTIVITY: 0, TERMINAL: 0, MARKET: 0 };
  }

  // Re-scale to 100 while keeping integers.
  const scaled: Record<WalletPool, number> = {
    MAIN: 0,
    ACTIVITY: 0,
    TERMINAL: 0,
    MARKET: 0,
  };

  let scaledSum = 0;
  for (const pool of ALL_POOLS) {
    const n = Math.floor((base[pool] * 100) / sum);
    scaled[pool] = n;
    scaledSum += n;
  }

  scaled.MAIN += 100 - scaledSum;
  return scaled;
}

function distributeTotal(
  totalInput: Prisma.Decimal | number | string,
  distribution: Record<WalletPool, number>,
): Record<WalletPool, Prisma.Decimal> {
  const total = toDecimal(totalInput);

  const allocated: Record<WalletPool, Prisma.Decimal> = {
    MAIN: new Prisma.Decimal(0),
    ACTIVITY: new Prisma.Decimal(0),
    TERMINAL: new Prisma.Decimal(0),
    MARKET: new Prisma.Decimal(0),
  };

  let sumAllocated = new Prisma.Decimal(0);
  for (const pool of ALL_POOLS) {
    const percent = distribution[pool];
    const share = total.mul(percent).div(100).floor();
    allocated[pool] = share;
    sumAllocated = sumAllocated.plus(share);
  }

  const remainder = total.minus(sumAllocated);
  allocated.MAIN = allocated.MAIN.plus(remainder);

  return allocated;
}

async function migrateWallet(walletId: string) {
  const wallet = await prisma.wallet.findUnique({
    where: { id: walletId },
    include: {
      poolBalances: true,
      distributions: true,
    },
  });

  if (!wallet) return null;

  const legacyBalance = wallet.usdBalance;
  const legacyReserved = wallet.usdReserved;

  const hasPoolSetup = wallet.poolBalances.length > 0 && wallet.distributions.length > 0;
  const requiresLegacyFallback = !hasPoolSetup;

  let effectiveMode = wallet.mode;
  let effectiveDistributionType = wallet.distributionType;

  if (requiresLegacyFallback) {
    effectiveMode = WalletMode.CROSS;
    effectiveDistributionType = WalletDistributionType.MANUAL;
  }

  if (effectiveMode === WalletMode.CROSS) {
    effectiveDistributionType = WalletDistributionType.MANUAL;
  }

  const normalizedDist =
    effectiveMode === WalletMode.CROSS
      ? { MAIN: 100, ACTIVITY: 0, TERMINAL: 0, MARKET: 0 }
      : normalizeDistribution(wallet.distributions.map(d => ({ pool: d.pool, percentage: d.percentage })));

  const balanceByPool: Record<WalletPool, Prisma.Decimal> = {
    MAIN: new Prisma.Decimal(0),
    ACTIVITY: new Prisma.Decimal(0),
    TERMINAL: new Prisma.Decimal(0),
    MARKET: new Prisma.Decimal(0),
  };
  const reservedByPool: Record<WalletPool, Prisma.Decimal> = {
    MAIN: new Prisma.Decimal(0),
    ACTIVITY: new Prisma.Decimal(0),
    TERMINAL: new Prisma.Decimal(0),
    MARKET: new Prisma.Decimal(0),
  };

  if (effectiveMode === WalletMode.CROSS) {
    balanceByPool.MAIN = toDecimal(legacyBalance);
    reservedByPool.MAIN = toDecimal(legacyReserved);
  } else {
    const dist =
      effectiveDistributionType === WalletDistributionType.AUTOMATIC ||
      effectiveDistributionType === WalletDistributionType.MANUAL
        ? normalizedDist
        : { MAIN: 100, ACTIVITY: 0, TERMINAL: 0, MARKET: 0 };

    const distributedBalance = distributeTotal(legacyBalance, dist);
    const distributedReserved = distributeTotal(legacyReserved, dist);

    for (const pool of ALL_POOLS) {
      balanceByPool[pool] = distributedBalance[pool];
      reservedByPool[pool] = distributedReserved[pool];
    }
  }

  if (DRY_RUN) {
    return {
      walletId: wallet.id,
      mode: effectiveMode,
      distributionType: effectiveDistributionType,
      fallbackApplied: requiresLegacyFallback,
      legacyBalance: legacyBalance.toString(),
      legacyReserved: legacyReserved.toString(),
      next: ALL_POOLS.map(pool => ({
        pool,
        usdBalance: balanceByPool[pool].toString(),
        usdReserved: reservedByPool[pool].toString(),
        percentage: normalizedDist[pool],
      })),
    };
  }

  await prisma.$transaction(async tx => {
    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        mode: effectiveMode,
        distributionType: effectiveDistributionType,
      },
    });

    for (const pool of ALL_POOLS) {
      await tx.walletDistribution.upsert({
        where: {
          walletId_pool: {
            walletId: wallet.id,
            pool,
          },
        },
        update: {
          percentage: normalizedDist[pool],
        },
        create: {
          walletId: wallet.id,
          pool,
          percentage: normalizedDist[pool],
        },
      });

      await tx.walletPoolBalance.upsert({
        where: {
          walletId_pool: {
            walletId: wallet.id,
            pool,
          },
        },
        update: {
          usdBalance: balanceByPool[pool],
          usdReserved: reservedByPool[pool],
        },
        create: {
          walletId: wallet.id,
          pool,
          usdBalance: balanceByPool[pool],
          usdReserved: reservedByPool[pool],
        },
      });
    }

    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        usdBalance: 0,
        usdReserved: 0,
      },
    });
  });

  return {
    walletId: wallet.id,
    mode: effectiveMode,
    distributionType: effectiveDistributionType,
    fallbackApplied: requiresLegacyFallback,
    legacyBalance: legacyBalance.toString(),
    legacyReserved: legacyReserved.toString(),
  };
}

async function main() {
  const wallets = await prisma.wallet.findMany({ select: { id: true } });

  console.log(`[wallet-migration] wallets=${wallets.length} dryRun=${DRY_RUN}`);

  let migrated = 0;
  for (const w of wallets) {
    const result = await migrateWallet(w.id);
    if (!result) continue;
    migrated += 1;

    if (DRY_RUN) {
      console.log(JSON.stringify(result));
    } else {
      console.log(`[wallet-migration] migrated wallet=${result.walletId}`);
    }
  }

  console.log(`[wallet-migration] done migrated=${migrated}`);
}

main()
  .catch(error => {
    console.error('[wallet-migration] failed', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

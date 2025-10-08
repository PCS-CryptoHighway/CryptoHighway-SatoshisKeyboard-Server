// scripts/backfill-merge-useritems.ts
/* eslint-disable no-console */
import 'dotenv/config';
import { PrismaClient, StoreItemStatus, UserItemReservationStatus } from '@prisma/client';
import winston from 'winston';

const prisma = new PrismaClient();

type Mode = 'fail' | 'cap';
const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const MODE: Mode = (args.find(a => a.startsWith('--mode='))?.split('=')[1] as Mode) ?? 'fail';
const PAGE_SIZE = Number(args.find(a => a.startsWith('--page-size='))?.split('=')[1] ?? 1000);

const logger = winston.createLogger({
  level: 'info',
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
    }),
  ],
});

async function main() {
  logger.info('backfill.start', { dryRun: DRY_RUN, mode: MODE, pageSize: PAGE_SIZE });

  // 0) Guard: quantity kolonu mevcut mu?
  // (Prisma şema güncelse zaten var; yine de defensif yaklaşım)
  const uiCols = await prisma.$queryRaw<{ column_name: string }[]>`
    SELECT column_name FROM information_schema.columns
    WHERE table_name='UserItem' AND column_name='quantity'`;
  if (uiCols.length === 0) {
    throw new Error('UserItem.quantity bulunamadı. Önce Adım 1 migration’ını uygulayın.');
  }

  // 1) Duplicate grupları bul
  const dupGroups = await prisma.$queryRaw<{ userId: string; itemId: string; cnt: bigint }[]>`
    SELECT "userId", "itemId", COUNT(*)::bigint AS cnt
    FROM "UserItem"
    GROUP BY "userId", "itemId"
    HAVING COUNT(*) > 1
    ORDER BY "userId", "itemId"
  `;
  logger.info('dup.groups.found', { groups: dupGroups.length });

  // 2) Merge + rewire
  for (let i = 0; i < dupGroups.length; i += PAGE_SIZE) {
    const batch = dupGroups.slice(i, i + PAGE_SIZE);
    for (const g of batch) await handleGroup(g.userId, g.itemId);
  }

  // 3) ACTIVE StoreItem → reservation idempotent create
  await backfillReservationsForActiveStoreItems();

  // 4) Aşım kontrolü
  await enforceNoExceedOrCap();

  logger.info('backfill.done', { dryRun: DRY_RUN, mode: MODE });
}

async function handleGroup(userId: string, itemId: string) {
  const userItems = await prisma.userItem.findMany({
    where: { userId, itemId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], // deterministik canonical
    include: {
      storeItems: { select: { id: true } },
      userItemReservations: { select: { id: true } },
    },
  });
  if (userItems.length <= 1) return;

  const canonical = userItems[0];
  const losers = userItems.slice(1);
  const totalQty = userItems.reduce((acc, ui) => acc + (ui.quantity ?? 1), 0);

  logger.info('group.merge.start', {
    userId,
    itemId,
    canonicalId: canonical.id,
    losers: losers.map(l => l.id),
    totalQuantity: totalQty,
  });
  if (DRY_RUN) return;

  await prisma.$transaction(async tx => {
    // 1) canonical.quantity = toplam
    await tx.userItem.update({ where: { id: canonical.id }, data: { quantity: totalQty } });

    const loserIds = losers.map(l => l.id);
    if (loserIds.length > 0) {
      // 2) StoreItem.rewire
      await tx.storeItem.updateMany({
        where: { userItemId: { in: loserIds } },
        data: { userItemId: canonical.id },
      });

      // 3) Var olan reservations → canonical’a
      await tx.userItemReservation.updateMany({
        where: { userItemId: { in: loserIds } },
        data: { userItemId: canonical.id, userId, itemId },
      });

      // 4) Loser UserItem’ları sil
      await tx.userItem.deleteMany({ where: { id: { in: loserIds } } });
    }
  });

  logger.info('group.merge.ok', {
    userId,
    itemId,
    canonicalId: canonical.id,
    totalQuantity: totalQty,
  });
}

async function backfillReservationsForActiveStoreItems() {
  logger.info('reservation.backfill.start');

  const activeItems = await prisma.storeItem.findMany({
    where: { status: StoreItemStatus.ACTIVE },
    select: { id: true, userItemId: true, itemId: true, quantity: true },
  });
  logger.info('reservation.backfill.candidates', { count: activeItems.length });

  for (const si of activeItems) {
    // Zaten reservation var mı? (storeItemId @@unique)
    const existing = await prisma.userItemReservation.findUnique({
      where: { storeItemId: si.id },
      select: { id: true },
    });
    if (existing) continue;

    const ui = await prisma.userItem.findUnique({
      where: { id: si.userItemId },
      select: { id: true, userId: true, itemId: true },
    });
    if (!ui) {
      logger.error('reservation.backfill.missingUserItem', {
        storeItemId: si.id,
        userItemId: si.userItemId,
      });
      continue;
    }

    if (DRY_RUN) {
      logger.info('reservation.create.dry', {
        storeItemId: si.id,
        userItemId: ui.id,
        qty: si.quantity,
      });
      continue;
    }

    await prisma.userItemReservation.create({
      data: {
        userId: ui.userId,
        itemId: si.itemId,
        userItemId: ui.id,
        storeItemId: si.id, // @@unique
        quantity: si.quantity,
        status: UserItemReservationStatus.ACTIVE,
      },
    });
    logger.info('reservation.create.ok', {
      storeItemId: si.id,
      userItemId: ui.id,
      qty: si.quantity,
    });
  }
}

async function enforceNoExceedOrCap() {
  logger.info('reservation.exceed.check.start');

  const rows = await prisma.$queryRaw<{ userItemId: string; activeQty: bigint; uiQty: number }[]>`
    SELECT r."userItemId",
           COALESCE(SUM((r."quantity" - r."consumedQuantity")), 0)::bigint AS "activeQty",
           ui."quantity" AS "uiQty"
    FROM "UserItemReservation" r
    JOIN "UserItem" ui ON ui."id" = r."userItemId"
    WHERE r."status" = 'ACTIVE'
    GROUP BY r."userItemId", ui."quantity"
    HAVING SUM((r."quantity" - r."consumedQuantity")) > ui."quantity"
  `;

  if (rows.length === 0) {
    logger.info('reservation.exceed.none');
    return;
  }

  logger.warn('reservation.exceed.found', { count: rows.length, mode: MODE });

  if (MODE === 'fail') {
    for (const r of rows) {
      logger.error('reservation.exceed.detail', {
        userItemId: r.userItemId,
        activeQty: String(r.activeQty),
        userItemQty: r.uiQty,
      });
    }
    throw new Error('Active reservations exceed userItem.quantity (mode=fail).');
  }

  // MODE=cap → en yeni reservations’tan başlayarak CANCELLED
  for (const r of rows) {
    let over = Number(r.activeQty) - r.uiQty;
    if (over <= 0) continue;

    logger.warn('reservation.exceed.cap.start', { userItemId: r.userItemId, over });

    if (DRY_RUN) continue;

    const reservations = await prisma.userItemReservation.findMany({
      where: { userItemId: r.userItemId, status: UserItemReservationStatus.ACTIVE },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, quantity: true, consumedQuantity: true },
    });

    for (const res of reservations) {
      if (over <= 0) break;
      const available = res.quantity - res.consumedQuantity;
      if (available <= 0) continue;

      await prisma.userItemReservation.update({
        where: { id: res.id },
        data: { status: UserItemReservationStatus.CANCELLED },
      });
      logger.info('reservation.cap.cancel', { reservationId: res.id, freed: available });
      over -= available;
    }

    if (over > 0) {
      logger.error('reservation.cap.incomplete', { userItemId: r.userItemId, remainingOver: over });
    } else {
      logger.warn('reservation.exceed.cap.done', { userItemId: r.userItemId });
    }
  }
}

main()
  .then(() => {
    logger.info('backfill.exit.ok');
    process.exit(0);
  })
  .catch(err => {
    logger.error('backfill.exit.error', { err: String(err?.message ?? err) });
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

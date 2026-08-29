import { PrismaClient } from '@prisma/client';
import sharedPrisma from '../../../src/core/config/db';
import * as fs from 'fs';
import * as path from 'path';

// 🔴 KENDİ İSTEMCİSİ YOK — PAYLAŞILAN SINGLETON (2026-08-29).
// Kapatılmayan her `new PrismaClient()` süit boyunca bir Postgres
// bağlantısı tutar; `max_connections=100` tavanına varınca SUÇSUZ
// testler `too many clients` ile kırmızıya döner (ölçüldü: iki koşumda
// 18 ve 86 kırmızı, KURBANLAR FARKLI). Teardown zaten singleton'ı
// `$disconnect` ediyor — ikinci bir kapatma kapısı açılmaz.
const prisma = sharedPrisma;
const ALL_POOLS = ['MAIN', 'ACTIVITY', 'TERMINAL', 'MARKET'] as const;

async function ensureMemoryCorePoolState(memoryCore: {
  id: string;
  p1xBalance?: string | number;
  p1xReserved?: string | number;
}) {
  const mainBalance = memoryCore.p1xBalance ?? 0;
  const mainReserved = memoryCore.p1xReserved ?? 0;

  for (const pool of ALL_POOLS) {
    await prisma.memoryCorePoolBalance.upsert({
      where: {
        memoryCoreId_pool: {
          memoryCoreId: memoryCore.id,
          pool,
        },
      },
      update: {},
      create: {
        memoryCoreId: memoryCore.id,
        pool,
        p1xBalance: pool === 'MAIN' ? mainBalance : 0,
        p1xReserved: pool === 'MAIN' ? mainReserved : 0,
      },
    });

    await prisma.memoryCoreDistribution.upsert({
      where: {
        memoryCoreId_pool: {
          memoryCoreId: memoryCore.id,
          pool,
        },
      },
      update: {},
      create: {
        memoryCoreId: memoryCore.id,
        pool,
        percentage: pool === 'MAIN' ? 100 : 0,
      },
    });
  }
}

export async function storeSeed() {
  const categories = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'category.seed.json'), 'utf-8'),
  );
  const games = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'game.seed.json'), 'utf-8'));
  const items = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'item.seed.json'), 'utf-8'));
  const useritems = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'user-item.seed.json'), 'utf-8'),
  );
  const storeItems = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'store-item.seed.json'), 'utf-8'),
  );
  const memoryCores = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'memoryCore.seed.json'), 'utf-8'));
  const userItemReservations = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'user-item-reservation.seed.json'), 'utf-8'),
  );

  for (const category of categories) {
    await prisma.category.upsert({
      where: { id: category.id },
      update: {},
      create: {
        id: category.id,
        name: category.name,
      },
    });
  }

  // GAME
  for (const game of games) {
    await prisma.game.upsert({
      where: { id: game.id },
      update: {},
      create: {
        id: game.id,
        name: game.name,
        description: game.description,
        status: game.status,
        icon: game.icon,
        gameCode: game.gameCode,
      },
    });
  }
  for (const item of items) {
    await prisma.item.upsert({
      where: { id: item.id },
      update: {},
      create: {
        id: item.id,
        gameId: item.gameId,
        categoryId: item.categoryId,
        name: item.name,
        imageUrl: item.imageUrl,
        itemCode: item.itemCode,
        description: item.description,
        status: item.status,
      },
    });
  }

  for (const userItem of useritems) {
    await prisma.userItem.upsert({
      where: { id: userItem.id },
      update: {},
      create: {
        ...userItem,
      },
    });
  }

  for (const storeItem of storeItems) {
    await prisma.storeItem.upsert({
      where: { id: storeItem.id },
      update: {},
      create: {
        ...storeItem,
      },
    });
  }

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
    await ensureMemoryCorePoolState(memoryCore);
  }

  for (const userItemReservation of userItemReservations) {
    await prisma.userItemReservation.upsert({
      where: { id: userItemReservation.id },
      update: {},
      create: { ...userItemReservation },
    });
  }
}

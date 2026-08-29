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

export async function photonSeed() {
  const filePath = path.resolve(__dirname, 'user.seed.json');
  const data = fs.readFileSync(filePath, 'utf-8');
  const users = JSON.parse(data);
  const rooms = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'room.seed.json'), 'utf-8'));
  const participants = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'participant.seed.json'), 'utf-8'),
  );
  const games = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'game.seed.json'), 'utf-8'));
  const categories = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'category.seed.json'), 'utf-8'),
  );
  const items = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'item.seed.json'), 'utf-8'));
  const userItems = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'user-item.seed.json'), 'utf-8'),
  );
  const memoryCores = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'memoryCore.seed.json'), 'utf-8'));
  const roles = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'role.seed.json'), 'utf-8'));
  const userRoles = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'user-role.seed.json'), 'utf-8'),
  );

  for (const user of users) {
    await prisma.user.upsert({
      where: { id: user.id },
      update: {},
      create: {
        ...user,
      },
    });
  }
  for (const role of roles) {
    await prisma.role.upsert({
      where: { id: role.id },
      update: {},
      create: {
        ...role,
      },
    });
  }
  for (const userRole of userRoles) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: userRole.userId, roleId: userRole.roleId } },
      update: {},
      create: { ...userRole },
    });
  }
  for (const game of games) {
    await prisma.game.upsert({
      where: { id: game.id },
      update: {},
      create: {
        ...game,
      },
    });
  }

  for (const room of rooms) {
    await prisma.room.upsert({
      where: { id: room.id },
      update: {},
      create: {
        ...room,
      },
    });
  }
  for (const category of categories) {
    await prisma.category.upsert({
      where: { id: category.id },
      update: {},
      create: {
        ...category,
      },
    });
  }
  for (const item of items) {
    await prisma.item.upsert({
      where: { id: item.id },
      update: {},
      create: {
        ...item,
      },
    });
  }
  for (const userItem of userItems) {
    await prisma.userItem.upsert({
      where: { id: userItem.id },
      update: {},
      create: {
        ...userItem,
      },
    });
  }
  for (const participant of participants) {
    await prisma.participant.upsert({
      where: { id: participant.id },
      update: {},
      create: {
        id: participant.id,
        photonRoomId: participant.photonRoomId,
        actorNumber: participant.actorNumber,
        userId: participant.userId,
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
}

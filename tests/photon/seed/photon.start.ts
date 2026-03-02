import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();
const ALL_POOLS = ['MAIN', 'ACTIVITY', 'TERMINAL', 'MARKET'] as const;

async function ensureWalletPoolState(wallet: {
  id: string;
  usdBalance?: string | number;
  usdReserved?: string | number;
}) {
  const mainBalance = wallet.usdBalance ?? 0;
  const mainReserved = wallet.usdReserved ?? 0;

  for (const pool of ALL_POOLS) {
    await prisma.walletPoolBalance.upsert({
      where: {
        walletId_pool: {
          walletId: wallet.id,
          pool,
        },
      },
      update: {},
      create: {
        walletId: wallet.id,
        pool,
        usdBalance: pool === 'MAIN' ? mainBalance : 0,
        usdReserved: pool === 'MAIN' ? mainReserved : 0,
      },
    });

    await prisma.walletDistribution.upsert({
      where: {
        walletId_pool: {
          walletId: wallet.id,
          pool,
        },
      },
      update: {},
      create: {
        walletId: wallet.id,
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
  const wallets = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'wallet.seed.json'), 'utf-8'));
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
    await ensureWalletPoolState(wallet);
  }
}

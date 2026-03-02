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

export async function userSeed() {
  const filePath = path.resolve(__dirname, 'user.seed.json');
  const data = fs.readFileSync(filePath, 'utf-8');
  const users = JSON.parse(data);
  const categories = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'category.seed.json'), 'utf-8'),
  );
  const games = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'game.seed.json'), 'utf-8'));
  const items = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'item.seed.json'), 'utf-8'));
  const userItems = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'user-item.seed.json'), 'utf-8'),
  );
  const wallets = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'wallet.seed.json'), 'utf-8'));
  const userRoles = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'user-role.seed.json'), 'utf-8'),
  );
  const storeItems = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'store-item.seed.json'), 'utf-8'),
  );
  const storeItemBids = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'store-item-bid.seed.json'), 'utf-8'),
  );
  const storeSales = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'user-store-sale.seed.json'), 'utf-8'),
  );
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

  for (const user of users) {
    await prisma.user.upsert({
      where: { id: user.id },
      update: {},
      create: {
        id: user.id,
        username: user.username,
        email: user.email,
        identities: user.identities,
        provider: user.provider,
        platform: user.platform,
        avatarUrl: user.avatarUrl,
        isVerified: user.isVerified,
        status: user.status,
        name: user.name,
      },
    });
  }

  for (const ur of userRoles) {
    await prisma.userRole.upsert({
      where: {
        userId_roleId: {
          userId: ur.userId,
          roleId: ur.roleId,
        },
      },
      update: {},
      create: {
        userId: ur.userId,
        roleId: ur.roleId,
      },
    });
  }

  for (const userItem of userItems) {
    await prisma.userItem.upsert({
      where: {
        id: userItem.id,
      },
      update: {},
      create: {
        ...userItem,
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

  for (const storeItem of storeItems) {
    await prisma.storeItem.upsert({
      where: { id: storeItem.id },
      update: {},
      create: {
        ...storeItem,
      },
    });
  }

  for (const storeItemBid of storeItemBids) {
    await prisma.storeItemBid.upsert({
      where: { id: storeItemBid.id },
      update: {},
      create: {
        ...storeItemBid,
      },
    });
  }

  for (const storeSale of storeSales) {
    await prisma.storeSale.upsert({
      where: { id: storeSale.id },
      update: {},
      create: {
        ...storeSale,
      },
    });
  }

  for (const userItemReservation of userItemReservations) {
    await prisma.userItemReservation.upsert({
      where: { id: userItemReservation.id },
      update: {},
      create: { ...userItemReservation },
    });
  }
}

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
  const memoryCores = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'memoryCore.seed.json'), 'utf-8'));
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

  // ─────────────────────────────────────────────────────────────────────────
  // TEKLİF AYNASI — DEFTER SÜRÜMÜ (2026-08-17)
  //
  // Teklif artık `StoreItemBid` satırı değil, `MarketDeployment` BUY emri
  // (split-brain fix). Prod'da eski tabloya HİÇ yazılmıyor (ölçüldü: 0 satır),
  // ama bu seed hâlâ onu dolduruyor ve üstüne kurulu testler var.
  //
  // Fixture, üretimin GERÇEĞİNE uydurulur — üretim koduna test için ölü dal
  // EKLENMEZ. Her eski teklif satırı, AYNI `id` ile bir defter BUY emri olarak
  // da yaratılır: böylece eski okuma yolları da (henüz taşınmadılar; gelen
  // teklif akışı ÜRÜN KARARI bekliyor) yeni yazma yolları da aynı kimliği
  // görür ve `cancelStoreItemBid` id'yi bulur.
  //
  // Durum eşlemesi teklif sözlüğünden defter sözlüğüne:
  //   PLACED → OPEN · ACCEPTED → FILLED · REJECTED/CANCELLED → CANCELLED
  // `reservedAmount` YALNIZ açık emirde doldurulur — kapanmış emrin rezervi
  // zaten iade edilmiştir; doldurmak iptal testinde sahte para üretirdi.
  const bidDurumu: Record<string, 'OPEN' | 'FILLED' | 'CANCELLED'> = {
    PLACED: 'OPEN',
    PENDING: 'OPEN',
    ACCEPTED: 'FILLED',
    SOLDOUT: 'FILLED',
    REJECTED: 'CANCELLED',
    CANCELLED: 'CANCELLED',
  };

  for (const storeItemBid of storeItemBids) {
    const ilan = storeItems.find((s: { id: string }) => s.id === storeItemBid.storeItemId);
    if (!ilan) continue;

    let net = await prisma.techNetwork.findFirst({
      where: { baseItemId: ilan.itemId, quoteAsset: 'P1X' },
      select: { id: true },
    });
    if (!net) {
      net = await prisma.techNetwork.create({
        data: { baseItemId: ilan.itemId, quoteAsset: 'P1X', status: 'ACTIVE' },
        select: { id: true },
      });
    }

    const durum = bidDurumu[storeItemBid.status] ?? 'OPEN';
    await prisma.marketDeployment.upsert({
      where: { id: storeItemBid.id },
      update: {},
      create: {
        id: storeItemBid.id,
        userId: storeItemBid.bidderId,
        techNetworkId: net.id,
        side: 'BUY',
        type: 'LIMIT',
        status: durum,
        price: storeItemBid.bid,
        quantity: 1,
        filledQuantity: durum === 'FILLED' ? 1 : 0,
        remainingQty: durum === 'OPEN' ? 1 : 0,
        reservedAmount: durum === 'OPEN' ? storeItemBid.bid : null,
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

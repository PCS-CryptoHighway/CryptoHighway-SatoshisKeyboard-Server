import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { NetWorthBreakdown, PnLResponse, PnlPeriod, UnifiedPnlStatsResponse } from './p1xelScore.types';
import { getMemoryCoreByUserId } from '../memoryCore/memoryCore.service';
import { getActiveMissionsWithPnl } from '../leverage/activeMission/activeMission.service';
import { ActiveMissionStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { coinFiyatKaynagi, type CoinFiyatKaynagi } from '../marketplace/coin-fiyati';
import { coinKapsamda } from '../market/coin-kapsami';
import { tabanUsdDegeri } from '../market/coin-birimi';

/**
 * Calculates the current Net Worth of a user.
 * Formula: Memory Core Balance + Memory Core Reserved + Inventory (Items * Last Price)
 */
export const calculateCurrentNetWorth = async (
  userId: string,
  coinKaynagi: CoinFiyatKaynagi = coinFiyatKaynagi(),
  t = Date.now(),
): Promise<NetWorthBreakdown> => {
  // 1. Get Memory Core Balance
  const memoryCore = await prisma.memoryCore.findUnique({
    where: { userId },
    include: { poolBalances: true },
  });

  if (!memoryCore) {
    throw new Error('MemoryCore not found');
  }

  // 2. Calculate Inventory Value
  // We need to fetch all user items and their corresponding TradePair lastPrice
  // Also include reserved quantities (Store Service, Market V2 Orders etc.)
  // 🔴 COİN SATIRI (Server COIN dilimi, 2026-10-02): adet `quantityE8`de,
  // `quantity` DB kilidiyle 0 ⇒ `quantity > 0` süzgeci coini hiç saymıyordu.
  // Kasa'dan coin almak P1X'i düşürüp karşılığını envantere koymadığı için
  // PnL'de TAM ZARAR görünüyordu ("Net Worth sabit kalır" sözü bozuktu).
  const userItems = await prisma.userItem.findMany({
    where: { userId, OR: [{ quantity: { gt: 0 } }, { quantityE8: { gt: 0n } }] },
    include: {
      item: {
        include: {
          techNetworksAsBase: {
            where: { quoteAsset: 'P1X', status: 'ACTIVE' }, // Only consider USD pairs
            take: 1, // Assume one primary USD pair
            select: { lastPrice: true },
          },
        },
      },
      userItemReservations: {
        where: { status: 'ACTIVE' },
        select: { quantity: true, consumedQuantity: true },
      },
      marketItemReservations: {
        where: { status: 'ACTIVE' },
        select: { quantity: true, consumedQuantity: true },
      },
      // Note: StoreItems usually use UserItemReservation, so we check that table.
      // If storeItems relation was needed directly, we'd check it, but reservation table is central.
    },
  });

  let inventoryValue = 0;
  const offlineCoins: string[] = [];

  for (const userItem of userItems) {
    // Coin: değer = E8 × CANLI Binance fiyatı (Kasa'nın aynı okuyucusu, aynı
    // tazelik). Pazar `lastPrice`ı DEĞİL — coinin gerçek fiyatı canlıdır.
    // Tik yoksa değer UYDURULMAZ: coin `offlineCoins`e yazılır, toplam eksik
    // ölçülmüş sayılır (çağıran anlık görüntü yazmaz).
    if (userItem.quantityE8 != null) {
      if (userItem.quantityE8 <= 0n) continue;
      const sembol = userItem.item.coinSymbol;
      const tik = coinKapsamda(sembol) ? await coinKaynagi.olc(sembol, t) : null;
      if (!tik) {
        offlineCoins.push(sembol ?? userItem.item.itemCode);
        continue;
      }
      const fiyatP1x = new Decimal(String(tik.price)).mul(100);
      inventoryValue += tabanUsdDegeri(userItem.quantityE8, fiyatP1x).toNumber();
      continue;
    }
    const tradePair = userItem.item.techNetworksAsBase[0];
    const price = tradePair?.lastPrice ? Number(tradePair.lastPrice) : 0;

    // Calculate Total Quantity = Available + Reserved (UserItemRes) + Reserved (MarketItemRes)
    const reservedQty = userItem.userItemReservations.reduce(
      (acc, r) => acc + (r.quantity - r.consumedQuantity),
      0,
    );
    const marketReservedQty = userItem.marketItemReservations.reduce(
      (acc, r) => acc + (r.quantity - r.consumedQuantity),
      0,
    );
    const totalQuantity = userItem.quantity + reservedQty + marketReservedQty;

    inventoryValue += price * totalQuantity;
  }

  const p1xBalance = memoryCore.poolBalances.reduce((sum, pb) => sum + Number(pb.p1xBalance), 0);
  const p1xReserved = memoryCore.poolBalances.reduce((sum, pb) => sum + Number(pb.p1xReserved), 0);
  // const pcsBalance = Number(memoryCore.pcsBalance); // Not directly used in Net Worth calculation for now
  // const goldBalance = 0; // MemoryCore model does not have goldBalance, assuming it's an Item or not tracked here.

  // Total Net Worth logic (FIX audit MEDIUM — birim P1X: sanal oyun-içi bakiye, gerçek para DEĞİL):
  // - P1X Balance: Likit oyun-içi fon
  // - P1X Reserved: Açık emir/pozisyonlardaki fon (hâlâ kullanıcıya ait)
  // - Inventory Value: Sahip olunan item'lar (Adet * Market Fiyatı)
  //
  // Item alımı / pozisyon açma, fonu Balance'tan Inventory/Reserved'a taşır.
  // Bu yüzden Net Worth sabit kalır, PnL düşmez.

  const total = p1xBalance + p1xReserved + inventoryValue;

  return {
    p1xBalance,
    p1xReserved,
    inventoryValue,
    total,
    offlineCoins,
  };
};

/**
 * Gets PnL statistics for 24h and 7d periods (FIX audit MEDIUM — birim P1X: sanal oyun-içi
 * bakiye; gerçek-para cashout/withdrawal YOKTUR. Ayrıca birebir kopya JSDoc bloğu tekildi.).
 * Formula: PnL = Current Net Worth - Start Net Worth.
 *
 * Logic:
 * - TopUp (oyun-içi P1X kazanımı): Net Worth artar -> PnL artar (gamified).
 * - Item/Pozisyon alımı: Balance -> Inventory/Reserved taşınır. Net Worth sabit -> PnL sabit.
 * - Item satışı (kâr): Net Worth artar -> PnL artar.
 * - Trade zararı / kötü refinement: Net Worth azalır -> PnL azalır.
 *
 * NOT: Tüm bakiyeler sanal oyun-içi P1X. Net Worth düşüşleri oyun-içi kayıpları yansıtır.
 */
export const getPnlStats = async (userId: string): Promise<PnLResponse> => {
  const current = await calculateCurrentNetWorth(userId);
  const now = new Date();

  // Helper to get base snapshot
  const getBaseSnapshot = async (lookbackMs: number) => {
    const targetDate = new Date(now.getTime() - lookbackMs);

    // 1. Try to find a snapshot older than targetDate (e.g. > 24h ago)
    const exactSnapshot = await prisma.memoryCoreSnapshot.findFirst({
      where: {
        memoryCore: { userId },
        snapshotDate: { lte: targetDate },
      },
      orderBy: { snapshotDate: 'desc' }, // Closest to targetDate from the past
    });

    // If we found a valid non-zero snapshot older than 24h, use it.
    if (exactSnapshot && Number(exactSnapshot.totalNetWorthP1x) > 0) {
      return exactSnapshot;
    }

    // 2. Fallback: If 24h ago was 0 (or didn't exist), find the FIRST NON-ZERO snapshot ever.
    // This helps "Day 1" users seeing their PnL relative to their first deposit/activity
    // rather than relative to 0 (which would just be +100% profit).
    const firstNonZero = await prisma.memoryCoreSnapshot.findFirst({
      where: {
        memoryCore: { userId },
        totalNetWorthP1x: { gt: 0 },
      },
      orderBy: { snapshotDate: 'asc' }, // Oldest first
    });

    if (firstNonZero) return firstNonZero;

    // 3. Absolute fallback to oldest if everything is 0
    const oldestSnapshot = await prisma.memoryCoreSnapshot.findFirst({
      where: { memoryCore: { userId } },
      orderBy: { snapshotDate: 'asc' },
    });

    return oldestSnapshot;
  };

  const snapshot24h = await getBaseSnapshot(24 * 60 * 60 * 1000);
  logger.debug('PnL Debug [24h]', {
    userId,
    current: current.total,
    foundSnapshotId: snapshot24h?.id,
    foundSnapshotDate: snapshot24h?.snapshotDate,
    foundSnapshotValue: snapshot24h?.totalNetWorthP1x,
    lookbackDate: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(),
  });

  const snapshot7d = await getBaseSnapshot(7 * 24 * 60 * 60 * 1000);
  logger.debug('PnL Debug [7d]', {
    userId,
    foundSnapshotId: snapshot7d?.id,
    foundSnapshotDate: snapshot7d?.snapshotDate,
  });

  const calcPnL = (startValue: number) => {
    // If start value is 0, but we have a current value, it means infinite growth (or 100% for display)
    // If both are 0, no change.
    if (startValue === 0) {
      if (current.total > 0) return { value: current.total, percentage: 100 };
      return { value: 0, percentage: 0 };
    }

    const value = current.total - startValue;
    const percentage = (value / startValue) * 100;
    return { value, percentage };
  };

  const pnl24h = calcPnL(snapshot24h ? Number(snapshot24h.totalNetWorthP1x) : current.total);
  const pnl7d = calcPnL(snapshot7d ? Number(snapshot7d.totalNetWorthP1x) : current.total);

  return {
    currentNetWorth: current.total,
    offlineCoins: current.offlineCoins,
    pnl24h,
    pnl7d,
  };
};

export const getUnifiedPnlStats = async (
  userId: string,
  period: PnlPeriod = '7d',
): Promise<UnifiedPnlStatsResponse> => {
  const current = await calculateCurrentNetWorth(userId);
  const now = new Date();

  // Balance and Gold Equivalent Calculation
  let balanceValue = 0;
  let goldValue = 0;
  try {
    const memoryCoreData = await getMemoryCoreByUserId(userId);
    balanceValue = Number(memoryCoreData.p1xBalance || 0);

    // Fetch GOLD/USD trade pair to calculate equivalent gold value of the USD balance
    const goldTradePair = await prisma.techNetwork.findFirst({
      where: {
        baseItem: {
          itemCode: 'GOLD',
        },
        quoteAsset: 'P1X',
        status: 'ACTIVE',
      },
      select: { lastPrice: true },
    });

    const goldPrice = goldTradePair?.lastPrice ? Number(goldTradePair.lastPrice) : 0;
    if (goldPrice > 0) {
      goldValue = balanceValue / goldPrice;
    }
  } catch (error) {
    logger.error('getUnifiedPnlStats: Error fetching memoryCore balance or gold price', { error });
  }

  // Determine lookback date based on period
  let lookbackMs = 7 * 24 * 60 * 60 * 1000;
  if (period === '24h') lookbackMs = 24 * 60 * 60 * 1000;
  if (period === '30d') lookbackMs = 30 * 24 * 60 * 60 * 1000;
  if (period === 'all') lookbackMs = 3650 * 24 * 60 * 60 * 1000; // ~10 years fallback

  // Helper to get base snapshot
  const getBaseSnapshot = async (timeMs: number) => {
    const targetDate = new Date(now.getTime() - timeMs);
    const exactSnapshot = await prisma.memoryCoreSnapshot.findFirst({
      where: { memoryCore: { userId }, snapshotDate: { lte: targetDate } },
      orderBy: { snapshotDate: 'desc' },
    });
    if (exactSnapshot && Number(exactSnapshot.totalNetWorthP1x) > 0) return exactSnapshot;

    const firstNonZero = await prisma.memoryCoreSnapshot.findFirst({
      where: {
        memoryCore: { userId },
        totalNetWorthP1x: { gt: 0 },
      },
      orderBy: { snapshotDate: 'asc' }, // Oldest first
    });

    if (firstNonZero) return firstNonZero;

    return prisma.memoryCoreSnapshot.findFirst({
      where: { memoryCore: { userId } },
      orderBy: { snapshotDate: 'asc' },
    });
  };

  const snapshot = await getBaseSnapshot(lookbackMs);
  const startValue = snapshot ? Number(snapshot.totalNetWorthP1x) : current.total;

  // Total PnL Calculation
  let totalPnlValue = 0;
  let totalPnlPercentage = 0;
  if (startValue === 0) {
    if (current.total > 0) {
      totalPnlValue = current.total;
      totalPnlPercentage = 100;
    }
  } else {
    totalPnlValue = current.total - startValue;
    totalPnlPercentage = (totalPnlValue / startValue) * 100;
  }

  // Positions Calculation (Unrealized & Realized PnL)
  let unrealizedValue = 0;
  let unrealizedEnergy = 0;
  let realizedValue = 0;
  let realizedEnergy = 0;

  try {
    const targetDate = new Date(now.getTime() - lookbackMs);

    const [openPositions, closedPositions] = await Promise.all([
      prisma.activeMission.findMany({
        where: { userId, status: ActiveMissionStatus.OPEN },
      }),
      prisma.activeMission.findMany({
        where: {
          userId,
          status: ActiveMissionStatus.CLOSED,
          closedAt: { gte: targetDate }, // Realized PnL uses time filter
        },
      }),
    ]);

    // Calculate Realized PnL (from closed positions)
    for (const pos of closedPositions) {
      realizedValue += Number(pos.craftedP1x || 0);
      realizedEnergy += Number(pos.baseEnergy || 0);
    }

    // Calculate Unrealized PnL (from open positions)
    const openPositionsWithPnl = await getActiveMissionsWithPnl(openPositions);
    for (const pos of openPositionsWithPnl) {
      unrealizedValue += Number(pos.craftedP1x || 0);
      unrealizedEnergy += Number(pos.baseEnergy || 0);
    }
  } catch (error) {
    logger.error('getUnifiedPnlStats: Error fetching positions', { error });
  }

  const getTrend = (val: number): 'positive' | 'negative' | 'neutral' => {
    if (val > 0) return 'positive';
    if (val < 0) return 'negative';
    return 'neutral';
  };

  return {
    offlineCoins: current.offlineCoins,
    balance: {
      value: balanceValue,
      goldValue: goldValue,
    },
    totalPnl: {
      value: totalPnlValue,
      percentage: totalPnlPercentage,
      trend: getTrend(totalPnlValue),
    },
    unrealizedPnl: {
      value: unrealizedValue,
      percentage: unrealizedEnergy > 0 ? (unrealizedValue / unrealizedEnergy) * 100 : 0,
      trend: getTrend(unrealizedValue),
    },
    realizedPnl: {
      value: realizedValue,
      percentage: realizedEnergy > 0 ? (realizedValue / realizedEnergy) * 100 : 0,
      trend: getTrend(realizedValue),
    },
  };
};

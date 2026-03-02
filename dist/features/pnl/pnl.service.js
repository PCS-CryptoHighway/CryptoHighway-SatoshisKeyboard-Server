"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUnifiedPnlStats = exports.getPnlStats = exports.calculateCurrentNetWorth = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const wallet_service_1 = require("../wallet/wallet.service");
const position_service_1 = require("../leverage/position/position.service");
const client_1 = require("@prisma/client");
/**
 * Calculates the current Net Worth of a user.
 * Formula: Wallet Balance + Wallet Reserved + Inventory (Items * Last Price)
 */
const calculateCurrentNetWorth = async (userId) => {
    // 1. Get Wallet Balance
    const wallet = await db_1.default.wallet.findUnique({
        where: { userId },
        include: { poolBalances: true },
    });
    if (!wallet) {
        throw new Error('Wallet not found');
    }
    // 2. Calculate Inventory Value
    // We need to fetch all user items and their corresponding TradePair lastPrice
    // Also include reserved quantities (Store Service, Market V2 Orders etc.)
    const userItems = await db_1.default.userItem.findMany({
        where: { userId, quantity: { gt: 0 } },
        include: {
            item: {
                include: {
                    tradePairsAsBase: {
                        where: { quoteAsset: 'USD', status: 'ACTIVE' }, // Only consider USD pairs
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
    for (const userItem of userItems) {
        const tradePair = userItem.item.tradePairsAsBase[0];
        const price = tradePair?.lastPrice ? Number(tradePair.lastPrice) : 0;
        // Calculate Total Quantity = Available + Reserved (UserItemRes) + Reserved (MarketItemRes)
        const reservedQty = userItem.userItemReservations.reduce((acc, r) => acc + (r.quantity - r.consumedQuantity), 0);
        const marketReservedQty = userItem.marketItemReservations.reduce((acc, r) => acc + (r.quantity - r.consumedQuantity), 0);
        const totalQuantity = userItem.quantity + reservedQty + marketReservedQty;
        inventoryValue += price * totalQuantity;
    }
    const usdBalance = wallet.poolBalances.reduce((sum, pb) => sum + Number(pb.usdBalance), 0);
    const usdReserved = wallet.poolBalances.reduce((sum, pb) => sum + Number(pb.usdReserved), 0);
    // const pcsBalance = Number(wallet.pcsBalance); // Not directly used in Net Worth calculation for now
    // const goldBalance = 0; // Wallet model does not have goldBalance, assuming it's an Item or not tracked here.
    // Total Net Worth logic:
    // - USD Balance: Liquid funds
    // - USD Reserved: Funds in open orders/positions (still owned by user)
    // - Inventory Value: Items owned (Quantity * Market Price)
    //
    // Spending USD to buy items or enter positions moves funds from Balance to Inventory or Reserved.
    // Therefore, Net Worth remains constant, and PnL does not drop.
    const total = usdBalance + usdReserved + inventoryValue;
    return {
        usdBalance,
        usdReserved,
        inventoryValue,
        total,
    };
};
exports.calculateCurrentNetWorth = calculateCurrentNetWorth;
/**
 * Gets PnL statistics for 24h and 7d periods.
 * Formula: PnL = Current Net Worth - Start Net Worth.
 *
 * Logic:
 * - Deposit (TopUp): Increases Current Net Worth -> PnL INCREASES (Gamified Hype).
 * - Buying Items/Positions: Moves Balance -> Inventory/Reserved. Net Worth stays same -> PnL stays same.
 * - Selling Items (Profit): Increases Net Worth -> PnL Increases.
 * - Trading Loss / Bad Refinement: Decreases Net Worth -> PnL Decreases.
 *
 * "Withdrawal" in this context refers to internal spending (buying assets), which is safe.
 * External withdrawals (Cashout) would naturally decrease PnL with this formula,
 * but since that feature is not active/defined, we assume PnL drops are valid "losses" or "cashouts".
 */
/**
 * Gets PnL statistics for 24h and 7d periods.
 * Formula: PnL = Current Net Worth - Start Net Worth.
 *
 * Logic:
 * - Deposit (TopUp): Increases Current Net Worth -> PnL INCREASES (Gamified Hype).
 * - Buying Items/Positions: Moves Balance -> Inventory/Reserved. Net Worth stays same -> PnL stays same.
 * - Selling Items (Profit): Increases Net Worth -> PnL Increases.
 * - Trading Loss / Bad Refinement: Decreases Net Worth -> PnL Decreases.
 *
 * "Withdrawal" in this context refers to internal spending (buying assets), which is safe.
 * External withdrawals (Cashout) would naturally decrease PnL with this formula,
 * but since that feature is not active/defined, we assume PnL drops are valid "losses" or "cashouts".
 */
const getPnlStats = async (userId) => {
    const current = await (0, exports.calculateCurrentNetWorth)(userId);
    const now = new Date();
    // Helper to get base snapshot
    const getBaseSnapshot = async (lookbackMs) => {
        const targetDate = new Date(now.getTime() - lookbackMs);
        // 1. Try to find a snapshot older than targetDate (e.g. > 24h ago)
        const exactSnapshot = await db_1.default.walletSnapshot.findFirst({
            where: {
                wallet: { userId },
                snapshotDate: { lte: targetDate },
            },
            orderBy: { snapshotDate: 'desc' }, // Closest to targetDate from the past
        });
        // If we found a valid non-zero snapshot older than 24h, use it.
        if (exactSnapshot && Number(exactSnapshot.totalNetWorthUsd) > 0) {
            return exactSnapshot;
        }
        // 2. Fallback: If 24h ago was 0 (or didn't exist), find the FIRST NON-ZERO snapshot ever.
        // This helps "Day 1" users seeing their PnL relative to their first deposit/activity
        // rather than relative to 0 (which would just be +100% profit).
        const firstNonZero = await db_1.default.walletSnapshot.findFirst({
            where: {
                wallet: { userId },
                totalNetWorthUsd: { gt: 0 },
            },
            orderBy: { snapshotDate: 'asc' }, // Oldest first
        });
        if (firstNonZero)
            return firstNonZero;
        // 3. Absolute fallback to oldest if everything is 0
        const oldestSnapshot = await db_1.default.walletSnapshot.findFirst({
            where: { wallet: { userId } },
            orderBy: { snapshotDate: 'asc' },
        });
        return oldestSnapshot;
    };
    /*
    const snapshot24h = await getBaseSnapshot(24 * 60 * 60 * 1000);
    const snapshot7d = await getBaseSnapshot(7 * 24 * 60 * 60 * 1000);
    */
    // Debug Logging
    const snapshot24h = await getBaseSnapshot(24 * 60 * 60 * 1000);
    console.log('PnL Debug [24h]:', {
        userId,
        current: current.total,
        foundSnapshotId: snapshot24h?.id,
        foundSnapshotDate: snapshot24h?.snapshotDate,
        foundSnapshotValue: snapshot24h?.totalNetWorthUsd,
        lookbackDate: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(),
    });
    const snapshot7d = await getBaseSnapshot(7 * 24 * 60 * 60 * 1000);
    console.log('PnL Debug [7d]:', {
        userId,
        foundSnapshotId: snapshot7d?.id,
        foundSnapshotDate: snapshot7d?.snapshotDate,
    });
    const calcPnL = (startValue) => {
        // If start value is 0, but we have a current value, it means infinite growth (or 100% for display)
        // If both are 0, no change.
        if (startValue === 0) {
            if (current.total > 0)
                return { value: current.total, percentage: 100 };
            return { value: 0, percentage: 0 };
        }
        const value = current.total - startValue;
        const percentage = (value / startValue) * 100;
        return { value, percentage };
    };
    const pnl24h = calcPnL(snapshot24h ? Number(snapshot24h.totalNetWorthUsd) : current.total);
    const pnl7d = calcPnL(snapshot7d ? Number(snapshot7d.totalNetWorthUsd) : current.total);
    return {
        currentNetWorth: current.total,
        pnl24h,
        pnl7d,
    };
};
exports.getPnlStats = getPnlStats;
const getUnifiedPnlStats = async (userId, period = '7d') => {
    const current = await (0, exports.calculateCurrentNetWorth)(userId);
    const now = new Date();
    // Balance and Gold Equivalent Calculation
    let balanceValue = 0;
    let goldValue = 0;
    try {
        const walletData = await (0, wallet_service_1.getWalletByUserId)(userId);
        balanceValue = Number(walletData.usdBalance || 0);
        // Fetch GOLD/USD trade pair to calculate equivalent gold value of the USD balance
        const goldTradePair = await db_1.default.tradePair.findFirst({
            where: {
                baseItem: {
                    itemCode: 'GOLD',
                },
                quoteAsset: 'USD',
                status: 'ACTIVE',
            },
            select: { lastPrice: true },
        });
        const goldPrice = goldTradePair?.lastPrice ? Number(goldTradePair.lastPrice) : 0;
        if (goldPrice > 0) {
            goldValue = balanceValue / goldPrice;
        }
    }
    catch (error) {
        console.error('getUnifiedPnlStats: Error fetching wallet balance or gold price', error);
    }
    // Determine lookback date based on period
    let lookbackMs = 7 * 24 * 60 * 60 * 1000;
    if (period === '24h')
        lookbackMs = 24 * 60 * 60 * 1000;
    if (period === '30d')
        lookbackMs = 30 * 24 * 60 * 60 * 1000;
    if (period === 'all')
        lookbackMs = 3650 * 24 * 60 * 60 * 1000; // ~10 years fallback
    // Helper to get base snapshot
    const getBaseSnapshot = async (timeMs) => {
        const targetDate = new Date(now.getTime() - timeMs);
        const exactSnapshot = await db_1.default.walletSnapshot.findFirst({
            where: { wallet: { userId }, snapshotDate: { lte: targetDate } },
            orderBy: { snapshotDate: 'desc' },
        });
        if (exactSnapshot && Number(exactSnapshot.totalNetWorthUsd) > 0)
            return exactSnapshot;
        const firstNonZero = await db_1.default.walletSnapshot.findFirst({
            where: {
                wallet: { userId },
                totalNetWorthUsd: { gt: 0 },
            },
            orderBy: { snapshotDate: 'asc' }, // Oldest first
        });
        if (firstNonZero)
            return firstNonZero;
        return db_1.default.walletSnapshot.findFirst({
            where: { wallet: { userId } },
            orderBy: { snapshotDate: 'asc' },
        });
    };
    const snapshot = await getBaseSnapshot(lookbackMs);
    const startValue = snapshot ? Number(snapshot.totalNetWorthUsd) : current.total;
    // Total PnL Calculation
    let totalPnlValue = 0;
    let totalPnlPercentage = 0;
    if (startValue === 0) {
        if (current.total > 0) {
            totalPnlValue = current.total;
            totalPnlPercentage = 100;
        }
    }
    else {
        totalPnlValue = current.total - startValue;
        totalPnlPercentage = (totalPnlValue / startValue) * 100;
    }
    // Positions Calculation (Unrealized & Realized PnL)
    let unrealizedValue = 0;
    let unrealizedMargin = 0;
    let realizedValue = 0;
    let realizedMargin = 0;
    try {
        const targetDate = new Date(now.getTime() - lookbackMs);
        const [openPositions, closedPositions] = await Promise.all([
            db_1.default.position.findMany({
                where: { userId, status: client_1.PositionStatus.OPEN },
            }),
            db_1.default.position.findMany({
                where: {
                    userId,
                    status: client_1.PositionStatus.CLOSED,
                    closedAt: { gte: targetDate }, // Realized PnL uses time filter
                },
            }),
        ]);
        // Calculate Realized PnL (from closed positions)
        for (const pos of closedPositions) {
            realizedValue += Number(pos.pnlUsd || 0);
            realizedMargin += Number(pos.marginUsd || 0);
        }
        // Calculate Unrealized PnL (from open positions)
        const openPositionsWithPnl = await (0, position_service_1.getPositionsWithPnl)(openPositions);
        for (const pos of openPositionsWithPnl) {
            unrealizedValue += Number(pos.pnlUsd || 0);
            unrealizedMargin += Number(pos.marginUsd || 0);
        }
    }
    catch (error) {
        console.error('getUnifiedPnlStats: Error fetching positions', error);
    }
    const getTrend = (val) => {
        if (val > 0)
            return 'positive';
        if (val < 0)
            return 'negative';
        return 'neutral';
    };
    return {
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
            percentage: unrealizedMargin > 0 ? (unrealizedValue / unrealizedMargin) * 100 : 0,
            trend: getTrend(unrealizedValue),
        },
        realizedPnl: {
            value: realizedValue,
            percentage: realizedMargin > 0 ? (realizedValue / realizedMargin) * 100 : 0,
            trend: getTrend(realizedValue),
        },
    };
};
exports.getUnifiedPnlStats = getUnifiedPnlStats;
//# sourceMappingURL=pnl.service.js.map
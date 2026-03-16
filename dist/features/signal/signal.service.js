"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.applySignal = exports.getSignalCards = exports.getSignalHistory = exports.getCurrentSignal = exports.updateCurrentSignal = exports.createSignal = void 0;
const crypto_1 = __importDefault(require("crypto"));
const db_1 = __importDefault(require("../../core/config/db"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const validate_1 = require("../../utils/validate");
const logger_1 = __importDefault(require("../../core/config/logger"));
const permission_service_1 = require("../../core/services/permission.service");
const binance_service_1 = require("../leverage/binance/binance.service");
const signal_schema_1 = require("./signal.schema");
const client_1 = require("@prisma/client");
const order_service_1 = require("../leverage/order/order.service");
const position_service_1 = require("../leverage/position/position.service");
const wallet_service_1 = require("../wallet/wallet.service");
const reward_queue_1 = require("../reward/reward.queue");
const notification_queue_1 = require("../notification/notification.queue");
const library_1 = require("@prisma/client/runtime/library");
const keyset_helpers_1 = require("../../utils/keyset-helpers");
const CASH_SYMBOLS = new Set(['USDT', 'USD', 'CASH']);
const toInteger = (num) => Math.floor(num);
const normalizeTradingSymbol = (symbol) => {
    const s = symbol.toUpperCase().trim();
    if (s.endsWith('USDT'))
        return s;
    return `${s}USDT`;
};
const normalizeSignalAssets = (assets) => {
    return assets
        .filter(asset => asset.percentage > 0)
        .map(asset => ({
        symbol: normalizeTradingSymbol(asset.symbol),
        percentage: asset.percentage,
    }))
        .filter(asset => !CASH_SYMBOLS.has(asset.symbol));
};
const buildSignalHash = (assets) => {
    const canonical = [...assets]
        .sort((a, b) => a.symbol.localeCompare(b.symbol))
        .map(a => `${a.symbol}:${a.percentage.toFixed(6)}`)
        .join('|');
    return crypto_1.default.createHash('sha256').update(canonical).digest('hex');
};
const buildTargetMargins = (usableBalance, assets) => {
    const totalPercentage = assets.reduce((acc, curr) => acc + curr.percentage, 0);
    const normalizationFactor = totalPercentage > 0 ? 100 / Math.max(100, totalPercentage) : 0;
    const target = new Map();
    for (const asset of assets) {
        const effectivePercentage = asset.percentage * normalizationFactor;
        const rawAllocation = usableBalance * (effectivePercentage / 100);
        const finalMarginUsd = toInteger(rawAllocation);
        if (finalMarginUsd >= 1) {
            target.set(asset.symbol, finalMarginUsd);
        }
    }
    return target;
};
const sumMargins = (positions) => {
    return positions.reduce((sum, pos) => sum.plus(pos.marginUsd), new library_1.Decimal(0));
};
const getSignalPoolBalance = (wallet) => {
    const activity = wallet.poolBalances.find(pb => pb.pool === 'ACTIVITY')?.usdBalance ?? new library_1.Decimal(0);
    const main = wallet.poolBalances.find(pb => pb.pool === 'MAIN')?.usdBalance ?? new library_1.Decimal(0);
    return wallet.mode === client_1.WalletMode.ISOLATED ? activity : main;
};
const getPriceSafe = async (symbol) => {
    try {
        return await (0, binance_service_1.getCurrentPrice)(symbol);
    }
    catch (error) {
        logger_1.default.warn('signal.price.snapshot.failed', { symbol, error });
        return new library_1.Decimal(0);
    }
};
const fetchPriceMap = async (symbols) => {
    const unique = Array.from(new Set(symbols));
    const pairs = await Promise.all(unique.map(async (symbol) => {
        const price = await getPriceSafe(symbol);
        return [symbol, price];
    }));
    return new Map(pairs);
};
const ensureSignalCycleForSignal = async (signal) => {
    const normalizedAssets = normalizeSignalAssets(signal.assets);
    const signalHash = buildSignalHash(normalizedAssets);
    const openCycle = await db_1.default.signalCycle.findFirst({
        where: { status: 'OPEN' },
        include: { assets: true },
        orderBy: { startedAt: 'desc' },
    });
    if (openCycle && openCycle.signalHash === signalHash) {
        return openCycle;
    }
    const entryPriceMap = await fetchPriceMap(normalizedAssets.map(a => a.symbol));
    const exitPriceMap = openCycle
        ? await fetchPriceMap(openCycle.assets.map(asset => asset.symbol))
        : new Map();
    return db_1.default.$transaction(async (tx) => {
        if (openCycle) {
            await tx.signalCycle.update({
                where: { id: openCycle.id },
                data: {
                    status: 'CLOSED',
                    endedAt: signal.createdAt,
                    endSignalId: signal.id,
                },
            });
            for (const asset of openCycle.assets) {
                const officialExitPrice = exitPriceMap.get(asset.symbol) ?? new library_1.Decimal(0);
                await tx.signalCycleAsset.update({
                    where: { id: asset.id },
                    data: { officialExitPrice },
                });
            }
        }
        return tx.signalCycle.create({
            data: {
                signalHash,
                startSignalId: signal.id,
                startedAt: signal.createdAt,
                assets: {
                    create: normalizedAssets.map(asset => ({
                        symbol: asset.symbol,
                        percentage: asset.percentage,
                        officialEntryPrice: entryPriceMap.get(asset.symbol) ?? new library_1.Decimal(0),
                    })),
                },
            },
            include: { assets: true },
        });
    });
};
const ensureSignalCycleFromCurrentSignal = async (signal) => {
    const openCycle = await db_1.default.signalCycle.findFirst({
        where: { status: 'OPEN' },
        include: { assets: true },
        orderBy: { startedAt: 'desc' },
    });
    if (openCycle)
        return openCycle;
    return ensureSignalCycleForSignal(signal);
};
const linkPositionToSession = async (positionId, sessionId) => {
    await db_1.default.position.update({
        where: { id: positionId },
        data: { signalSessionId: sessionId },
    });
};
const openSignalOrder = async (params) => {
    const order = await (0, order_service_1.createOrder)({
        userId: params.userId,
        symbol: params.symbol,
        side: client_1.PositionSide.LONG,
        type: client_1.OrderType.MARKET,
        mode: client_1.PositionMode.MARKET,
        leverage: 1,
        marginUsd: params.marginUsd.toString(),
        source: client_1.OrderSource.SIGNAL,
    });
    const position = await db_1.default.position.findUnique({
        where: { orderId: order.id },
    });
    if (position) {
        await linkPositionToSession(position.id, params.sessionId);
    }
    return { order, position };
};
const increaseSignalPositionMargin = async (params) => {
    const marketPrice = await getPriceSafe(params.position.symbol);
    await db_1.default.$transaction(async (tx) => {
        const current = await tx.position.findFirst({
            where: {
                id: params.position.id,
                userId: params.userId,
                status: client_1.PositionStatus.OPEN,
                source: client_1.OrderSource.SIGNAL,
            },
        });
        if (!current) {
            throw new error_1.HttpError(409, 'Position state changed; cannot scale', undefined, 'POSITION_STATE_CHANGED');
        }
        await (0, wallet_service_1.withDrawFunds)(tx, {
            userId: params.userId,
            amount: params.addMarginUsd,
            source: 'BALANCE',
            pool: 'ACTIVITY',
        });
        const leverage = new library_1.Decimal(current.leverage);
        const oldQty = current.marginUsd.mul(leverage).div(current.entryPrice);
        const addQty = params.addMarginUsd.mul(leverage).div(marketPrice);
        const newQty = oldQty.plus(addQty);
        const newEntryPrice = newQty.gt(0)
            ? current.entryPrice.mul(oldQty).plus(marketPrice.mul(addQty)).div(newQty)
            : current.entryPrice;
        const newMargin = current.marginUsd.plus(params.addMarginUsd);
        await tx.position.update({
            where: { id: current.id },
            data: {
                signalSessionId: params.sessionId,
                marginUsd: newMargin,
                sizeUsd: newMargin.mul(leverage),
                entryPrice: newEntryPrice,
            },
        });
    });
};
const reconcileSignalPositions = async (params) => {
    const openPositions = await db_1.default.position.findMany({
        where: {
            userId: params.userId,
            status: client_1.PositionStatus.OPEN,
            source: client_1.OrderSource.SIGNAL,
        },
    });
    const bySymbol = new Map();
    for (const pos of openPositions) {
        if (!bySymbol.has(pos.symbol)) {
            bySymbol.set(pos.symbol, pos);
        }
    }
    const results = [];
    let addedMarginUsd = new library_1.Decimal(0);
    for (const [symbol, targetMargin] of params.targetMargins.entries()) {
        const existing = bySymbol.get(symbol);
        try {
            if (!existing) {
                const opened = await openSignalOrder({
                    userId: params.userId,
                    symbol,
                    marginUsd: targetMargin,
                    sessionId: params.sessionId,
                });
                addedMarginUsd = addedMarginUsd.plus(targetMargin);
                results.push({
                    symbol,
                    status: 'OPENED',
                    orderId: opened.order.id,
                    positionId: opened.position?.id,
                    amountUsd: targetMargin.toString(),
                });
                continue;
            }
            if (!existing.signalSessionId || existing.signalSessionId !== params.sessionId) {
                await linkPositionToSession(existing.id, params.sessionId);
                results.push({
                    symbol,
                    status: 'LINKED',
                    positionId: existing.id,
                    amountUsd: '0',
                });
            }
            const delta = new library_1.Decimal(targetMargin).minus(existing.marginUsd);
            if (delta.gt(0)) {
                await increaseSignalPositionMargin({
                    userId: params.userId,
                    position: existing,
                    addMarginUsd: delta,
                    sessionId: params.sessionId,
                });
                addedMarginUsd = addedMarginUsd.plus(delta);
                results.push({
                    symbol,
                    status: 'SCALED',
                    positionId: existing.id,
                    amountUsd: delta.toFixed(0, library_1.Decimal.ROUND_DOWN),
                });
            }
        }
        catch (error) {
            logger_1.default.error('signal.apply.asset_failed', {
                symbol,
                error,
                targetMargin,
            });
            results.push({ symbol, status: 'FAILED', error });
        }
    }
    return { results, addedMarginUsd };
};
const finalizeSession = async (session) => {
    const closedPositions = await db_1.default.position.findMany({
        where: {
            signalSessionId: session.id,
            status: client_1.PositionStatus.CLOSED,
            source: client_1.OrderSource.SIGNAL,
        },
    });
    const realizedPnlUsd = closedPositions.reduce((sum, pos) => sum.plus(pos.pnlUsd), new library_1.Decimal(0));
    const playerPnlPercent = session.contributionUsd.gt(0)
        ? realizedPnlUsd.div(session.contributionUsd).mul(100)
        : null;
    const officialPnlPercentValue = session.cycle.assets.reduce((sum, asset) => {
        if (!asset.officialExitPrice || asset.officialEntryPrice.lte(0))
            return sum;
        const symbolPct = new library_1.Decimal(asset.percentage).div(100);
        const pctChange = asset.officialExitPrice.minus(asset.officialEntryPrice).div(asset.officialEntryPrice);
        return sum.plus(symbolPct.mul(pctChange).mul(100));
    }, new library_1.Decimal(0));
    return db_1.default.userSignalSession.update({
        where: { id: session.id },
        data: {
            status: 'CLOSED',
            playerExitAt: new Date(),
            officialExitAt: session.cycle.endedAt ?? new Date(),
            realizedPnlUsd,
            officialPnlPercent: session.cycle.endedAt ? officialPnlPercentValue : null,
            playerPnlPercent,
        },
    });
};
const createSession = async (params) => {
    const now = new Date();
    return db_1.default.userSignalSession.create({
        data: {
            userId: params.userId,
            cycleId: params.cycleId,
            playerEntryAt: now,
            officialEntryAt: params.cycleStartedAt,
            lastSeenSignalId: params.signalId,
        },
    });
};
const computeTargetForUser = async (userId, cycle) => {
    const wallet = await (0, wallet_service_1.getWalletByUserId)(userId);
    const openSignalPositions = await db_1.default.position.findMany({
        where: {
            userId,
            status: client_1.PositionStatus.OPEN,
            source: client_1.OrderSource.SIGNAL,
        },
    });
    const openMargin = sumMargins(openSignalPositions);
    const totalCapital = getSignalPoolBalance(wallet).plus(openMargin);
    const usableBalance = toInteger(Number(totalCapital) * 0.95);
    const cycleAssets = cycle.assets.map(asset => ({
        symbol: asset.symbol,
        percentage: asset.percentage,
    }));
    const targetMargins = buildTargetMargins(usableBalance, cycleAssets);
    const targetTotal = Array.from(targetMargins.values()).reduce((sum, val) => sum + val, 0);
    return {
        wallet,
        openSignalPositions,
        targetMargins,
        usableBalance,
        targetTotal,
        currentAppliedTotal: Number(openMargin.toFixed(0, library_1.Decimal.ROUND_DOWN)),
    };
};
const createSignal = async (data) => {
    try {
        const parsed = (0, validate_1.validate)(signal_schema_1.createSignalCommandSchema, data);
        logger_1.default.debug('signal.create.start', { data: parsed });
        (0, permission_service_1.ensurePermission)('signal/CREATE', { allowRoles: ['ADMIN'] });
        const { assets, ...signalData } = parsed;
        const result = await db_1.default.signal.create({
            data: {
                ...signalData,
                assets: {
                    create: assets,
                },
            },
            include: {
                assets: true,
            },
        });
        await ensureSignalCycleForSignal(result);
        logger_1.default.info('signal.create.success', { signalId: result.id });
        // Find all users who should be notified (example: just fetch active sessions or all users realistically, but here we query latest 1000 for safety to not OOM)
        const activeSessions = await db_1.default.userSignalSession.findMany({
            where: { status: 'OPEN' },
            select: { userId: true },
        });
        if (activeSessions.length > 0) {
            const payloads = activeSessions.map(session => ({
                userId: session.userId,
                topic: client_1.NotificationTopic.SYSTEM,
                templateKey: 'signal_created',
                data: {
                    marketTrend: result.marketTrend ?? 'N/A',
                },
            }));
            (0, notification_queue_1.sendNotificationEventBulk)(payloads).catch(err => logger_1.default.error('signal.create.notif.failed', { err }));
        }
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Signal');
    }
};
exports.createSignal = createSignal;
const updateCurrentSignal = async (data) => {
    try {
        const parsed = (0, validate_1.validate)(signal_schema_1.updateSignalCommandSchema, data);
        logger_1.default.debug('signal.update.start', { data: parsed });
        (0, permission_service_1.ensurePermission)('signal/CREATE', { allowRoles: ['ADMIN'] });
        const currentSignal = await db_1.default.signal.findFirst({
            orderBy: { createdAt: 'desc' },
            include: { assets: true },
        });
        if (!currentSignal) {
            throw new error_1.HttpError(404, 'No active signal found to update.');
        }
        const { assets, ...signalData } = parsed;
        // Check if there are keys to update
        if (Object.keys(signalData).length === 0 && !assets) {
            return currentSignal;
        }
        const result = await db_1.default.$transaction(async (tx) => {
            // 1. Update text/prob data on Signal
            const updatedSignal = await tx.signal.update({
                where: { id: currentSignal.id },
                data: signalData,
                include: { assets: true },
            });
            // 2. If assets changed, delete old assets and recreate, then ensure new cycle hash.
            if (assets) {
                await tx.signalAsset.deleteMany({
                    where: { signalId: updatedSignal.id },
                });
                await tx.signalAsset.createMany({
                    data: assets.map((a) => ({
                        ...a,
                        signalId: updatedSignal.id,
                    })),
                });
                const reloadedSignal = await tx.signal.findUniqueOrThrow({
                    where: { id: updatedSignal.id },
                    include: { assets: true },
                });
                return reloadedSignal;
            }
            return updatedSignal;
        });
        // If assets changed, it might rotate the ongoing positions to a new cycle hash internally via our helper
        if (assets) {
            await ensureSignalCycleForSignal(result);
        }
        logger_1.default.info('signal.update.success', { signalId: result.id });
        // Broadcast update notification to followers
        const activeSessions = await db_1.default.userSignalSession.findMany({
            where: { status: 'OPEN' },
            select: { userId: true },
        });
        if (activeSessions.length > 0) {
            const payloads = activeSessions.map(session => ({
                userId: session.userId,
                topic: client_1.NotificationTopic.SYSTEM,
                templateKey: 'signal_updated',
                data: {
                    marketTrend: result.marketTrend ?? 'N/A',
                },
            }));
            (0, notification_queue_1.sendNotificationEventBulk)(payloads).catch(err => logger_1.default.error('signal.update.notif.failed', { err }));
        }
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'SignalUpdate');
    }
};
exports.updateCurrentSignal = updateCurrentSignal;
const getCurrentSignal = async () => {
    try {
        (0, permission_service_1.ensurePermission)('signal/READ', { allowRoles: ['ADMIN', 'USER'] });
        logger_1.default.debug('signal.get.current.start');
        const result = await db_1.default.signal.findFirst({
            orderBy: {
                createdAt: 'desc',
            },
            include: {
                assets: true,
            },
        });
        if (!result)
            throw new error_1.HttpError(404, 'Signal not found');
        logger_1.default.info('signal.get.current.success', { signalId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Signal');
    }
};
exports.getCurrentSignal = getCurrentSignal;
const getSignalHistory = async (userId, query) => {
    try {
        (0, permission_service_1.ensurePermission)('signal/READ', { ownerId: userId, allowRoles: ['USER', 'ADMIN'] });
        const parsed = (0, validate_1.validate)(signal_schema_1.getSignalHistoryRequestSchema, { query }).query;
        const where = {};
        if (parsed.from || parsed.to) {
            where.createdAt = {
                ...(parsed.from ? { gte: new Date(parsed.from) } : {}),
                ...(parsed.to ? { lte: new Date(parsed.to) } : {}),
            };
        }
        if (!parsed.includeCurrent) {
            const current = await db_1.default.signal.findFirst({
                orderBy: { createdAt: 'desc' },
                select: { id: true },
            });
            if (current) {
                where.id = { not: current.id };
            }
        }
        const cursorPayload = (0, keyset_helpers_1.decodeCursor)(parsed.cursor);
        if (cursorPayload) {
            const createdAt = new Date(cursorPayload.createdAt);
            where.OR = [
                { createdAt: { lt: createdAt } },
                {
                    AND: [{ createdAt }, { id: { lt: cursorPayload.id } }],
                },
            ];
        }
        const take = parsed.limit + 1;
        const rows = await db_1.default.signal.findMany({
            where,
            include: { assets: true },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take,
        });
        const hasMore = rows.length > parsed.limit;
        const data = hasMore ? rows.slice(0, parsed.limit) : rows;
        const last = data[data.length - 1];
        const nextCursor = hasMore && last
            ? (0, keyset_helpers_1.encodeCursor)({
                createdAt: last.createdAt.toISOString(),
                id: last.id,
            })
            : undefined;
        return {
            data,
            cursor: nextCursor,
            limit: parsed.limit,
        };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'SignalHistory');
    }
};
exports.getSignalHistory = getSignalHistory;
const getSignalCards = async (userId, query) => {
    try {
        (0, permission_service_1.ensurePermission)('signal/READ', { ownerId: userId, allowRoles: ['USER', 'ADMIN'] });
        const parsed = (0, validate_1.validate)(signal_schema_1.getSignalHistoryRequestSchema, { query }).query;
        const where = {
            userId,
            ...(parsed.includeCurrent ? {} : { status: 'CLOSED' }),
        };
        if (parsed.from || parsed.to) {
            where.playerEntryAt = {
                ...(parsed.from ? { gte: new Date(parsed.from) } : {}),
                ...(parsed.to ? { lte: new Date(parsed.to) } : {}),
            };
        }
        const cursorPayload = (0, keyset_helpers_1.decodeCursor)(parsed.cursor);
        if (cursorPayload) {
            const playerEntryAt = new Date(cursorPayload.playerEntryAt);
            where.OR = [
                { playerEntryAt: { lt: playerEntryAt } },
                {
                    AND: [{ playerEntryAt }, { id: { lt: cursorPayload.id } }],
                },
            ];
        }
        const take = parsed.limit + 1;
        const rows = await db_1.default.userSignalSession.findMany({
            where,
            include: {
                cycle: {
                    include: {
                        assets: true,
                    },
                },
            },
            orderBy: [{ playerEntryAt: 'desc' }, { id: 'desc' }],
            take,
        });
        const hasMore = rows.length > parsed.limit;
        const data = hasMore ? rows.slice(0, parsed.limit) : rows;
        const last = data[data.length - 1];
        const nextCursor = hasMore && last
            ? (0, keyset_helpers_1.encodeCursor)({
                playerEntryAt: last.playerEntryAt.toISOString(),
                id: last.id,
            })
            : undefined;
        return {
            data: data.map(card => ({
                id: card.id,
                status: card.status,
                entryAt: card.playerEntryAt,
                exitAt: card.playerExitAt,
                officialEntryAt: card.officialEntryAt,
                officialExitAt: card.officialExitAt,
                officialPnlPercent: card.officialPnlPercent,
                playerPnlPercent: card.playerPnlPercent,
                cycleId: card.cycleId,
                assets: card.cycle.assets.map(asset => ({
                    symbol: asset.symbol,
                    percentage: asset.percentage,
                })),
            })),
            cursor: nextCursor,
            limit: parsed.limit,
        };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'SignalCards');
    }
};
exports.getSignalCards = getSignalCards;
const applySignal = async (userId) => {
    try {
        logger_1.default.info('signal.apply.start', { userId });
        const signal = await (0, exports.getCurrentSignal)();
        const cycle = await ensureSignalCycleFromCurrentSignal(signal);
        let rotatedToNewSignal = false;
        const existingOpenSession = await db_1.default.userSignalSession.findFirst({
            where: { userId, status: 'OPEN' },
            include: { cycle: { include: { assets: true } } },
            orderBy: { createdAt: 'desc' },
        });
        if (existingOpenSession && existingOpenSession.cycleId !== cycle.id) {
            await (0, position_service_1.closeAllPositions)(userId, undefined, client_1.OrderSource.SIGNAL);
            await finalizeSession(existingOpenSession);
            rotatedToNewSignal = true;
        }
        const reusableSession = existingOpenSession && existingOpenSession.cycleId === cycle.id ? existingOpenSession : null;
        const createdSessionNow = !reusableSession;
        const activeSession = reusableSession
            ? reusableSession
            : await createSession({
                userId,
                cycleId: cycle.id,
                cycleStartedAt: cycle.startedAt,
                signalId: signal.id,
            });
        const computed = await computeTargetForUser(userId, cycle);
        if (computed.targetMargins.size === 0 && computed.openSignalPositions.length === 0) {
            throw new error_1.HttpError(400, 'Insufficient funds to apply signal');
        }
        const wasSameSignal = activeSession.lastSeenSignalId === signal.id;
        const missingAnyTarget = Array.from(computed.targetMargins.keys()).some(symbol => !computed.openSignalPositions.some(pos => pos.symbol === symbol));
        const { results, addedMarginUsd } = await reconcileSignalPositions({
            userId,
            sessionId: activeSession.id,
            targetMargins: computed.targetMargins,
        });
        const actionHappened = results.some(result => result.status === 'OPENED' || result.status === 'SCALED');
        const updatedSession = await db_1.default.userSignalSession.update({
            where: { id: activeSession.id },
            data: {
                lastSeenSignalId: signal.id,
                ...(addedMarginUsd.gt(0)
                    ? {
                        contributionUsd: { increment: addedMarginUsd },
                    }
                    : {}),
                lastTargetAppliedUsd: new library_1.Decimal(computed.targetTotal),
                ...(!createdSessionNow && missingAnyTarget
                    ? { deviatedAt: activeSession.deviatedAt ?? new Date() }
                    : {}),
            },
        });
        if (actionHappened) {
            (0, reward_queue_1.sendRewardEvent)({ type: 'SIGNAL_APPLIED', userId }).catch(error => {
                logger_1.default.error('signal.apply.reward.event.error', { error });
            });
        }
        if (!actionHappened) {
            const message = wasSameSignal ? 'Sinyalleri zaten uygulamışsın.' : 'Sinyalleri takip ediyorsun.';
            return {
                applied: false,
                action: wasSameSignal ? 'NOOP_ALREADY_APPLIED' : 'NOOP_FOLLOWING',
                message,
                signalStatus: updatedSession.deviatedAt ? 'DEVIATED' : 'APPLIED',
                results,
                meta: {
                    cycleId: cycle.id,
                    addedMarginUsd: '0',
                },
            };
        }
        const openedCount = results.filter(r => r.status === 'OPENED').length;
        const scaledCount = results.filter(r => r.status === 'SCALED').length;
        const action = rotatedToNewSignal
            ? 'ROTATED_TO_NEW_SIGNAL'
            : !createdSessionNow && missingAnyTarget
                ? 'REOPENED_AFTER_MANUAL_CLOSE'
                : openedCount > 0 && scaledCount === 0
                    ? 'APPLIED_FIRST_TIME'
                    : scaledCount > 0 && openedCount === 0
                        ? 'SCALED_WITH_NEW_BALANCE'
                        : 'APPLIED_FIRST_TIME';
        const message = !createdSessionNow && missingAnyTarget
            ? 'Sinyallerin dışında hareket ediyorsunuz. Bu oyun deneyimi size aittir.'
            : action === 'ROTATED_TO_NEW_SIGNAL'
                ? 'Sinyal değiştiği için pozisyonlar güncellendi.'
                : action === 'SCALED_WITH_NEW_BALANCE'
                    ? 'Yeni bakiye mevcut pozisyona eklendi.'
                    : 'Sinyaller uygulandı.';
        logger_1.default.info('signal.apply.success', { userId, action, results });
        return {
            applied: true,
            action,
            message,
            signalStatus: updatedSession.deviatedAt ? 'DEVIATED' : 'APPLIED',
            results,
            meta: {
                cycleId: cycle.id,
                addedMarginUsd: addedMarginUsd.toFixed(0, library_1.Decimal.ROUND_DOWN),
            },
        };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'SignalApplication');
    }
};
exports.applySignal = applySignal;
//# sourceMappingURL=signal.service.js.map
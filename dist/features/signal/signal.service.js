"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSignalPositions = exports.applySignal = exports.getCurrentSignal = exports.createSignal = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const validate_1 = require("../../utils/validate");
const logger_1 = __importDefault(require("../../core/config/logger"));
const permission_service_1 = require("../../core/services/permission.service");
const signal_schema_1 = require("./signal.schema");
const client_1 = require("@prisma/client");
const order_service_1 = require("../leverage/order/order.service");
const position_service_1 = require("../leverage/position/position.service");
const wallet_service_1 = require("../wallet/wallet.service");
const reward_queue_1 = require("../reward/reward.queue");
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
        logger_1.default.info('signal.create.success', { signalId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Signal');
    }
};
exports.createSignal = createSignal;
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
const toInteger = (num) => {
    return Math.floor(num);
};
const applySignal = async (userId) => {
    try {
        logger_1.default.info('signal.apply.start', { userId });
        await (0, position_service_1.closeAllPositions)(userId);
        const signal = await (0, exports.getCurrentSignal)();
        const wallet = await (0, wallet_service_1.getWalletByUserId)(userId);
        if (!wallet || wallet.usdBalance.lte(0)) {
            throw new error_1.HttpError(400, 'Insufficient funds to apply signal');
        }
        const SAFE_MULTIPLIER = 0.95;
        const currentBalance = Number(wallet.usdBalance);
        const usableBalance = toInteger(currentBalance * SAFE_MULTIPLIER);
        const results = [];
        const totalPercentage = signal.assets.reduce((acc, curr) => acc + curr.percentage, 0);
        const normalizationFactor = totalPercentage > 0 ? 100 / Math.max(100, totalPercentage) : 0;
        for (const asset of signal.assets) {
            if (['USDT', 'USD', 'CASH'].includes(asset.symbol.toUpperCase())) {
                continue;
            }
            if (asset.percentage <= 0)
                continue;
            const effectivePercentage = asset.percentage * normalizationFactor;
            const rawAllocation = usableBalance * (effectivePercentage / 100);
            const finalMarginUsd = toInteger(rawAllocation);
            let tradingSymbol = asset.symbol.toUpperCase();
            if (!tradingSymbol.endsWith('USDT')) {
                tradingSymbol += 'USDT';
            }
            try {
                if (finalMarginUsd < 1) {
                    continue;
                }
                const order = await (0, order_service_1.createOrder)({
                    userId,
                    symbol: tradingSymbol,
                    side: client_1.PositionSide.LONG,
                    type: client_1.OrderType.MARKET,
                    mode: client_1.PositionMode.MARKET,
                    leverage: 1,
                    marginUsd: finalMarginUsd.toString(),
                    source: client_1.OrderSource.SIGNAL,
                });
                results.push({ symbol: asset.symbol, status: 'OPENED', orderId: order.id });
            }
            catch (err) {
                logger_1.default.error('signal.apply.asset_failed', {
                    symbol: asset.symbol,
                    error: err,
                    attemptedAmount: finalMarginUsd,
                });
                results.push({ symbol: asset.symbol, status: 'FAILED', error: err });
            }
        }
        logger_1.default.info('signal.apply.success', { userId, results });
        (0, reward_queue_1.sendRewardEvent)({ type: 'SIGNAL_APPLIED', userId }).catch(error => {
            logger_1.default.error('signal.apply.reward.event.error', { error });
        });
        return { applied: true, results };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'SignalApplication');
    }
};
exports.applySignal = applySignal;
const getSignalPositions = async (userId) => {
    try {
        logger_1.default.debug('signal.positions.start', { userId });
        const positions = await db_1.default.position.findMany({
            where: {
                userId,
                source: client_1.OrderSource.SIGNAL,
            },
            orderBy: {
                openedAt: 'desc',
            },
        });
        logger_1.default.info('signal.positions.success', { userId, count: positions.length });
        return positions;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'SignalPositions');
    }
};
exports.getSignalPositions = getSignalPositions;
//# sourceMappingURL=signal.service.js.map
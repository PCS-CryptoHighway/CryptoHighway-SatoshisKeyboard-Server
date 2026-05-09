"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllPurchases = exports.purchase = void 0;
const purchase_schema_1 = require("./purchase.schema");
const validate_1 = require("../../utils/validate");
const logger_1 = __importDefault(require("../../core/config/logger"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const store_provider_1 = __importDefault(require("../store-provider"));
const db_1 = __importDefault(require("../../core/config/db"));
const client_1 = require("@prisma/client");
const item_service_1 = require("../item/item.service");
const memoryCore_service_1 = require("../memoryCore/memoryCore.service");
const caravan_topup_service_1 = require("../caravan/topup/caravan.topup.service");
const caravan_item_service_1 = require("../caravan/item/caravan.item.service");
const permission_service_1 = require("../../core/services/permission.service");
const deployment_by_1 = require("../../utils/deployment-by");
const filter_parser_1 = require("../../utils/filter-parser");
const purchase_config_1 = require("./purchase.config");
const cursor_helper_1 = require("../../utils/cursor-helper");
const context_1 = require("../../core/config/context");
const purchase = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('purchase/CREATE', { allowRoles: ['USER'] });
        const command = (0, validate_1.validate)(purchase_schema_1.createPurhaseCommandSchema, data);
        logger_1.default.debug('purchase.start', { command });
        let providerProductId;
        let transactionPayload;
        if (command.type === client_1.PurchaseType.ITEM) {
            let item;
            try {
                item = await (0, caravan_item_service_1.getCaravanItem)(command.caravanItemId);
            }
            catch {
                // caravanItemId UUID ile bulunamadıysa Apple/Google product ID ile dene
                const caravanItemByProductId = await db_1.default.caravanItem.findFirst({
                    where: {
                        storeProduct: {
                            OR: [
                                { appleProductId: command.caravanItemId },
                                { googleProductId: command.caravanItemId },
                            ],
                        },
                        status: 'ACTIVE',
                        startsAt: { lte: new Date() },
                        endsAt: { gt: new Date() },
                    },
                    include: {
                        storeProduct: true,
                        item: true,
                    },
                });
                if (!caravanItemByProductId) {
                    throw new error_1.HttpError(404, 'Caravan item not found');
                }
                item = {
                    ...caravanItemByProductId,
                    itemId: caravanItemByProductId.item.id,
                    appleProductId: caravanItemByProductId.storeProduct.appleProductId,
                    googleProductId: caravanItemByProductId.storeProduct.googleProductId,
                };
            }
            providerProductId =
                command.provider === client_1.PaymentProvider.APPLE ? item.appleProductId : item.googleProductId;
            transactionPayload = { type: client_1.PurchaseType.ITEM, itemId: item.itemId };
        }
        else {
            const topup = await (0, caravan_topup_service_1.getTopUp)(command.topupId);
            providerProductId =
                command.provider === client_1.PaymentProvider.APPLE ? topup.appleProductId : topup.googleProductId;
            // GOLD currency ise item ID'sini bul
            let goldItemId;
            if (topup.currency === 'GOLD') {
                const goldItem = await db_1.default.item.findUnique({
                    where: { itemCode: 'GOLD' },
                    select: { id: true },
                });
                if (!goldItem) {
                    throw new error_1.HttpError(500, 'GOLD item not found in database');
                }
                goldItemId = goldItem.id;
            }
            transactionPayload = {
                type: client_1.PurchaseType.TOPUP,
                amount: topup.amount,
                currency: topup.currency,
                itemId: goldItemId,
            };
        }
        const validationResult = await store_provider_1.default.validate({
            provider: command.provider,
            token: command.receipt,
            productId: providerProductId,
        });
        if (!validationResult.success || !validationResult.isValid) {
            // Server-side full detay log, client'a sadece kısa mesaj.
            logger_1.default.warn('purchase.validation.failed', {
                provider: command.provider,
                transactionId: validationResult.transactionId,
                validationError: validationResult.error,
            });
            throw new error_1.HttpError(400, 'Purchase validation failed', {
                provider: command.provider,
                transactionId: validationResult.transactionId,
            }, 'PURCHASE_VALIDATION_ERROR');
        }
        // ---- Idempotency + integrity check ----
        // (provider, transactionId) Purchase tablosunda @@unique — aynı transaction iki kez credit olmasın.
        // Schema constraint DB seviyesinde koruma, bu katman hatasız UX + consume retry sağlıyor.
        const existingPurchase = await db_1.default.purchase.findUnique({
            where: {
                provider_transactionId: {
                    provider: command.provider,
                    transactionId: validationResult.transactionId,
                },
            },
        });
        if (existingPurchase) {
            if (existingPurchase.userId !== command.userId) {
                // Aynı Apple/Google transactionId başka bir kullanıcı hesabı altında zaten işlenmiş.
                // Hak sahipliği çakışması — integrity hatası, 409.
                logger_1.default.error('purchase.integrity.userMismatch', {
                    transactionId: validationResult.transactionId,
                    existingUserId: existingPurchase.userId,
                    attemptedUserId: command.userId,
                });
                throw new error_1.HttpError(409, 'This transaction has already been processed under a different account', {
                    provider: command.provider,
                    transactionId: validationResult.transactionId,
                }, 'TRANSACTION_ALREADY_CLAIMED');
            }
            logger_1.default.info('purchase.idempotent.hit', {
                transactionId: validationResult.transactionId,
                existingPurchaseId: existingPurchase.id,
                userId: existingPurchase.userId,
            });
            // Önceki seansta consume başarısız olmuş olabilir — tekrar dener (provider'lar idempotent).
            try {
                await store_provider_1.default.consume(command.provider, command.receipt, providerProductId);
                logger_1.default.info('purchase.consume.retry.success', {
                    transactionId: validationResult.transactionId,
                });
            }
            catch (consumeError) {
                logger_1.default.error('purchase.consume.retry.failed', {
                    error: consumeError,
                    transactionId: validationResult.transactionId,
                });
            }
            return existingPurchase;
        }
        const fullPurchaseData = {
            ...command,
            transactionId: validationResult.transactionId,
            originalTransactionId: validationResult.originalTransactionId ?? '',
        };
        let purchase;
        try {
            purchase = await _processPurchaseTransaction(fullPurchaseData, transactionPayload);
        }
        catch (createError) {
            // Race condition: pre-check'ten sonra paralel bir istek aynı transaction için kayıt oluşturdu.
            // @@unique([provider, transactionId]) sayesinde P2002 geldi, prismaProblems 409'a çevirdi.
            const isAlreadyExists = createError instanceof error_1.HttpError && createError.code === error_1.ErrorCode.ENTITY_ALREADY_EXISTS;
            if (isAlreadyExists) {
                const winner = await db_1.default.purchase.findUnique({
                    where: {
                        provider_transactionId: {
                            provider: command.provider,
                            transactionId: validationResult.transactionId,
                        },
                    },
                });
                if (winner && winner.userId === command.userId) {
                    logger_1.default.info('purchase.idempotent.race', {
                        transactionId: validationResult.transactionId,
                        winnerPurchaseId: winner.id,
                    });
                    return winner;
                }
            }
            throw createError;
        }
        try {
            await store_provider_1.default.consume(command.provider, command.receipt, providerProductId);
            logger_1.default.info('purchase.consume.success', { transactionId: validationResult.transactionId });
        }
        catch (consumeError) {
            logger_1.default.error('purchase.consume.failed', {
                error: consumeError,
                receipt: command.receipt,
            });
        }
        return purchase;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Purchase');
    }
};
exports.purchase = purchase;
const _processPurchaseTransaction = async (data, payload) => {
    try {
        const result = await db_1.default.$transaction(async (tx) => {
            const purchase = await tx.purchase.create({
                data: {
                    ...data,
                    status: client_1.PurchaseStatus.COMPLETED,
                    processedAt: new Date(),
                    validatedAt: new Date(),
                },
            });
            if (payload.type === client_1.PurchaseType.ITEM) {
                await (0, item_service_1.addItemToUser)(tx, data.userId, payload.itemId);
            }
            else if (payload.type === client_1.PurchaseType.TOPUP) {
                // GOLD currency ise UserItem olarak ekle, değilse memoryCore'a deposit et
                if (payload.currency === 'GOLD' && payload.itemId) {
                    await (0, item_service_1.addItemToUserWithQuantity)(tx, data.userId, payload.itemId, payload.amount.toNumber());
                    logger_1.default.info('purchase.gold.added', {
                        userId: data.userId,
                        amount: payload.amount.toString(),
                    });
                }
                else {
                    await (0, memoryCore_service_1.depositFunds)(tx, {
                        amount: payload.amount,
                        userId: data.userId,
                    });
                }
            }
            return purchase;
        });
        logger_1.default.info('processPurchase.success', { data });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Purchase');
    }
};
const getAllPurchases = async (req) => {
    try {
        (0, permission_service_1.ensurePermission)('purchase/QUERY', { allowRoles: ['ADMIN', 'USER'] });
        const { query, cursor, limit, sort } = req.query;
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        logger_1.default.debug('purchase.getAll.start', { query, cursor, limit, sort });
        const where = {
            ...(isAdmin ? (0, filter_parser_1.buildWhere)({ query }) : { userId: (0, context_1.getSecureContext)()?.userId }),
        };
        const orderBy = (0, deployment_by_1.buildOrderBy)(sort, purchase_config_1.PURCHASE_SORT_CFG, purchase_config_1.PURCHASE_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.purchase.findMany,
            sortCfg: purchase_config_1.PURCHASE_SORT_CFG,
            cursorDefaults: purchase_config_1.PURCHASE_CURSOR_DEFAULTS,
            where,
            orderByRaw: orderBy,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('purchase.getAll.success.cursor', { result });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Purchase');
    }
};
exports.getAllPurchases = getAllPurchases;
//# sourceMappingURL=purchase.service.js.map
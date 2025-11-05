"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processCaravanStatusUpdates = void 0;
const db_1 = __importDefault(require("../core/config/db"));
const logger_1 = __importDefault(require("../core/config/logger"));
const client_1 = require("@prisma/client");
/**
 * Caravan item'larının statülerini tarihlerine göre günceller.
 * 1. Başlangıç zamanı gelen 'SCHEDULED' item'ları 'ACTIVE' yapar.
 * 2. Bitiş zamanı geçen 'ACTIVE' item'ları 'ENDED' yapar.
 */
const processCaravanStatusUpdates = async () => {
    const now = new Date();
    logger_1.default.info('caravan.job.start', { now: now.toISOString() });
    try {
        const activationResult = await db_1.default.caravanItem.updateMany({
            where: {
                status: client_1.CaravanItemStatus.SCHEDULED,
                startsAt: {
                    lte: now,
                },
            },
            data: {
                status: client_1.CaravanItemStatus.ACTIVE,
            },
        });
        if (activationResult.count > 0) {
            logger_1.default.info('caravan.job.activate.success', {
                count: activationResult.count,
            });
        }
        const expirationResult = await db_1.default.caravanItem.updateMany({
            where: {
                status: client_1.CaravanItemStatus.ACTIVE,
                endsAt: {
                    lte: now,
                },
            },
            data: {
                status: client_1.CaravanItemStatus.ENDED,
            },
        });
        if (expirationResult.count > 0) {
            logger_1.default.info('caravan.job.expire.success', {
                count: expirationResult.count,
            });
        }
        logger_1.default.info('caravan.job.finish', {
            activated: activationResult.count,
            expired: expirationResult.count,
        });
        return {
            activated: activationResult.count,
            expired: expirationResult.count,
        };
    }
    catch (error) {
        logger_1.default.error('caravan.job.error', { error });
    }
};
exports.processCaravanStatusUpdates = processCaravanStatusUpdates;
//# sourceMappingURL=caravan.job.js.map
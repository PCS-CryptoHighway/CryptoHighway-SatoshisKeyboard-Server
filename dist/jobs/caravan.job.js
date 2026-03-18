"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processCaravanStatusUpdates = void 0;
const db_1 = __importDefault(require("../core/config/db"));
const logger_1 = __importDefault(require("../core/config/logger"));
const client_1 = require("@prisma/client");
const caravan_item_status_1 = require("../features/caravan/item/caravan.item.status");
/**
 * Caravan item stat�lerini tarihlerine g�re normalize eder.
 * CANCELED kay�tlar korunur.
 */
const processCaravanStatusUpdates = async () => {
    const now = new Date();
    logger_1.default.info('caravan.job.start', { now: now.toISOString() });
    try {
        const items = await db_1.default.caravanItem.findMany({
            where: {
                status: {
                    not: client_1.CaravanItemStatus.CANCELED,
                },
            },
            select: {
                id: true,
                status: true,
                startsAt: true,
                endsAt: true,
            },
        });
        let activated = 0;
        let scheduled = 0;
        let expired = 0;
        for (const item of items) {
            const nextStatus = (0, caravan_item_status_1.resolveCaravanItemStatus)({
                startsAt: item.startsAt,
                endsAt: item.endsAt,
                now,
            });
            if (nextStatus === item.status) {
                continue;
            }
            await db_1.default.caravanItem.update({
                where: { id: item.id },
                data: { status: nextStatus },
            });
            if (nextStatus === client_1.CaravanItemStatus.ACTIVE) {
                activated += 1;
            }
            else if (nextStatus === client_1.CaravanItemStatus.SCHEDULED) {
                scheduled += 1;
            }
            else if (nextStatus === client_1.CaravanItemStatus.ENDED) {
                expired += 1;
            }
        }
        logger_1.default.info('caravan.job.finish', {
            total: items.length,
            activated,
            scheduled,
            expired,
        });
        return {
            total: items.length,
            activated,
            scheduled,
            expired,
        };
    }
    catch (error) {
        logger_1.default.error('caravan.job.error', { error });
        throw error;
    }
};
exports.processCaravanStatusUpdates = processCaravanStatusUpdates;
//# sourceMappingURL=caravan.job.js.map
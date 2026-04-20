"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.tryGrantEarlyUserReward = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const problems_1 = require("../../utils/problems");
const error_1 = require("../../core/types/error");
const library_1 = require("@prisma/client/runtime/library");
const pre_registration_service_1 = require("../pre-registration/pre-registration.service");
const notification_queue_1 = require("../notification/notification.queue");
const client_1 = require("@prisma/client");
const user_item_service_1 = require("../user/item/user.item.service");
const EARLY_USER_TOTAL_SLOTS = 10_000;
const EARLY_USER_REWARD_GOLD = new library_1.Decimal('3000');
const EARLY_USER_REWARD_ITEMS = ['APS_MASTER', 'OMEGATSU_MASTER', 'FIRE_MASTER'];
const tryGrantEarlyUserReward = async (userId) => {
    try {
        logger_1.default.debug('earlyUserReward.check.start', { userId });
        await db_1.default.$transaction(async (tx) => {
            const user = await tx.user.findUnique({
                where: { id: userId },
                select: { id: true, email: true },
            });
            if (!user?.email) {
                logger_1.default.warn('earlyUserReward.user_has_no_email', { userId });
                return;
            }
            const email = user.email.trim().toLowerCase();
            const existing = await tx.earlyUserReward.findUnique({
                where: { userId: user.id },
            });
            if (existing) {
                logger_1.default.info('earlyUserReward.already_granted', {
                    userId: user.id,
                    segment: existing.segment,
                });
                return;
            }
            const isPreReg = await (0, pre_registration_service_1.isPreRegisteredEmail)(email);
            const preRegTotal = await (0, pre_registration_service_1.getPreRegistrationCount)();
            const reservedPreRegSlots = Math.min(preRegTotal, EARLY_USER_TOTAL_SLOTS);
            const generalSlots = EARLY_USER_TOTAL_SLOTS - reservedPreRegSlots;
            const [preRegGrantedCount, generalGrantedCount] = await Promise.all([
                tx.earlyUserReward.count({ where: { segment: 'PREREG' } }),
                tx.earlyUserReward.count({ where: { segment: 'GENERAL' } }),
            ]);
            let segment = null;
            if (isPreReg) {
                if (preRegGrantedCount < reservedPreRegSlots) {
                    segment = 'PREREG';
                }
                else {
                    logger_1.default.info('earlyUserReward.prereg_slots_exhausted', {
                        userId: user.id,
                        preRegTotal,
                        reservedPreRegSlots,
                        preRegGrantedCount,
                    });
                }
            }
            else {
                if (generalGrantedCount < generalSlots) {
                    segment = 'GENERAL';
                }
                else {
                    logger_1.default.info('earlyUserReward.general_slots_exhausted', {
                        userId: user.id,
                        generalSlots,
                        generalGrantedCount,
                    });
                }
            }
            if (!segment) {
                logger_1.default.info('earlyUserReward.not_eligible', {
                    userId: user.id,
                    isPreReg,
                    preRegTotal,
                    reservedPreRegSlots,
                    preRegGrantedCount,
                    generalSlots,
                    generalGrantedCount,
                });
                return;
            }
            await (0, user_item_service_1.addUserItemByCode)(tx, user.id, 'GOLD', EARLY_USER_REWARD_GOLD.toNumber());
            for (const itemCode of EARLY_USER_REWARD_ITEMS) {
                await (0, user_item_service_1.addUserItemByCode)(tx, user.id, itemCode, 1);
            }
            await tx.earlyUserReward.create({
                data: {
                    userId: user.id,
                    segment,
                },
            });
            logger_1.default.info('earlyUserReward.granted', {
                userId: user.id,
                segment,
                amount: EARLY_USER_REWARD_GOLD.toString(),
            });
            const playerNumber = preRegGrantedCount + generalGrantedCount + 1;
            await (0, notification_queue_1.sendNotificationEvent)({
                userId: user.id,
                topic: client_1.NotificationTopic.SYSTEM,
                templateKey: 'early_user_reward',
                data: {
                    amountGold: EARLY_USER_REWARD_GOLD.toString(),
                    playerNumber: playerNumber.toString(),
                },
            });
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'EarlyUserReward');
    }
};
exports.tryGrantEarlyUserReward = tryGrantEarlyUserReward;
//# sourceMappingURL=early-user-reward.service.js.map
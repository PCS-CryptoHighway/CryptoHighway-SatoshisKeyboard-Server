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
const subscription_grant_service_1 = require("../subscription/grant/subscription-grant.service");
/**
 * Early User Reward — İlk 10.000 kullanıcıya **Basic subscription ömür boyu hediye**
 * + mevcut welcome content (3.000 GOLD + APS/OMEGATSU/FIRE master item'ları).
 *
 * Prensip: "Dönüştür, silme" (plan §16 + feedback_transform_dont_delete).
 *   Eski davranış (3.000 GOLD + 3 master grant) SAKLANIR.
 *   Üstüne Basic UserSubscription (lifetime, originalTransactionId=null marker) EKLENİR.
 *   Final tier spec (§10.5 / §19.7) geldiğinde bu welcome content Basic first-grant
 *   içeriği olarak sayılır; ek/değişiklik oradan yönetilir.
 *
 * Spec (2026-04-23):
 *   Kullanıcı "ilk 10.000 üyeye Basic subscription hediye" kararı aldı. Mevcut
 *   item/gold hediyesi Basic'in welcome seti olarak korunur.
 *   Premium/Pro/Ultimate dört tier de herkes için ücretli IAP.
 *
 * İdempotency: ikinci çağrı → `earlyUserReward.findUnique(userId)` hit → noop return.
 * Slot yönetimi: PREREG + GENERAL segment split korunur.
 */
const EARLY_USER_TOTAL_SLOTS = 10_000;
const EARLY_USER_REWARD_GOLD = new library_1.Decimal('3000');
const EARLY_USER_REWARD_ITEMS = ['APS_MASTER', 'OMEGATSU_MASTER', 'FIRE_MASTER'];
const BASIC_APPLE_PRODUCT_ID = 'com.cryptohighway.sub.basic';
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
            // 1. Idempotency anchor.
            // Eski versiyonda welcome content (3K GOLD + 3 master) yazılmış ama
            // Basic subscription grant'ı YOKTU (BASIC_APPLE_PRODUCT_ID seed'de
            // henüz tanımlanmamıştı, branch warn'a giderdi). Bu user'lar için
            // earlyUserReward row var ama UserSubscription yok — Early Adopter
            // Basic hediyesinden mahrum kalıyorlar. Self-heal: row varsa AMA
            // Basic sub yoksa, sadece Basic sub'ı grant et.
            const existing = await tx.earlyUserReward.findUnique({
                where: { userId: user.id },
            });
            if (existing) {
                const hasBasicSub = await tx.userSubscription.findFirst({
                    where: {
                        userId: user.id,
                        subscriptionPlan: {
                            storeProduct: { appleProductId: BASIC_APPLE_PRODUCT_ID },
                        },
                        status: client_1.SubscriptionStatus.ACTIVE,
                    },
                });
                if (hasBasicSub) {
                    logger_1.default.info('earlyUserReward.already_granted', {
                        userId: user.id,
                        segment: existing.segment,
                    });
                    return;
                }
                // Self-heal path — existing welcome content + idempotency row kalır,
                // sadece eksik Basic sub'ı grant edip return ederiz.
                logger_1.default.info('earlyUserReward.backfill.basicSubMissing', {
                    userId: user.id,
                    segment: existing.segment,
                });
                await grantBasicSubscriptionOnly(tx, user.id);
                return;
            }
            // 2. Slot eligibility — PREREG / GENERAL.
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
            // 3. Welcome content (korunan davranış): 3.000 GOLD + 3 master item.
            //    Bu içerik, spec §19.7 Basic first-grant satırı doldurulana kadar
            //    minimum viable grant olarak durur.
            await (0, user_item_service_1.addUserItemByCode)(tx, user.id, 'GOLD', EARLY_USER_REWARD_GOLD.toNumber());
            for (const itemCode of EARLY_USER_REWARD_ITEMS) {
                await (0, user_item_service_1.addUserItemByCode)(tx, user.id, itemCode, 1);
            }
            // 4. Basic subscription grant (yeni davranış — additive).
            //    UserSubscription row → "ACTIVE — Early Supporter" rozet mümkün olur.
            const basicPlan = await tx.subscriptionPlan.findFirst({
                where: { storeProduct: { appleProductId: BASIC_APPLE_PRODUCT_ID } },
            });
            if (basicPlan) {
                const newSub = await tx.userSubscription.create({
                    data: {
                        userId: user.id,
                        subscriptionPlanId: basicPlan.id,
                        storeProductId: basicPlan.storeProductId,
                        // Real Apple/Google purchase değil — grant marker.
                        platform: client_1.PaymentProvider.APPLE,
                        status: client_1.SubscriptionStatus.ACTIVE,
                        startsAt: new Date(),
                        expiresAt: null, // Lifetime
                        isAutoRenewing: false,
                    },
                });
                // Plan'ın rol ataması (idempotent upsert).
                if (basicPlan.roleToAssignId) {
                    await tx.userRole.upsert({
                        where: {
                            userId_roleId: {
                                userId: user.id,
                                roleId: basicPlan.roleToAssignId,
                            },
                        },
                        update: {},
                        create: {
                            userId: user.id,
                            roleId: basicPlan.roleToAssignId,
                        },
                    });
                }
                // Tier grant — EARLY_ADOPTER reason. Legacy welcome content'e ek olarak
                // Basic tier first-grant (plan §10.5 / §19.7) uygulanır. Aylık tick
                // `lfa-subscription-monthly-grant` cron'u tarafından sürdürülecek.
                await (0, subscription_grant_service_1.grantTierRewards)(user.id, 1, // Basic
                {
                    reason: client_1.SubscriptionGrantReason.EARLY_ADOPTER,
                    subscriptionId: newSub.id,
                    monthIndex: 0,
                }, tx);
                logger_1.default.info('earlyUserReward.basicSubGranted', {
                    userId: user.id,
                    subscriptionId: newSub.id,
                    subscriptionPlanId: basicPlan.id,
                });
            }
            else {
                // Seed tamamlanmamış — welcome content yine de grant edilir, subscription sonra gelir.
                logger_1.default.warn('earlyUserReward.basicPlanMissing', {
                    userId: user.id,
                    productId: BASIC_APPLE_PRODUCT_ID,
                    hint: 'Run seedStoreProducts + seedSubscriptionPlans.',
                });
            }
            // 5. Idempotency anchor row.
            await tx.earlyUserReward.create({
                data: {
                    userId: user.id,
                    segment,
                },
            });
            logger_1.default.info('earlyUserReward.granted', {
                userId: user.id,
                segment,
                welcomeGold: EARLY_USER_REWARD_GOLD.toString(),
                welcomeItems: EARLY_USER_REWARD_ITEMS,
                basicSubGranted: !!basicPlan,
            });
            // 6. Bildirim.
            const playerNumber = preRegGrantedCount + generalGrantedCount + 1;
            await (0, notification_queue_1.sendNotificationEvent)({
                userId: user.id,
                topic: client_1.NotificationTopic.SYSTEM,
                templateKey: 'early_user_reward',
                data: {
                    amountGold: EARLY_USER_REWARD_GOLD.toString(),
                    playerNumber: playerNumber.toString(),
                    cap: EARLY_USER_TOTAL_SLOTS.toString(),
                    tier: 'Basic',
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
/**
 * Backfill helper — eski earlyUserReward row'u olan user'lar için yalnız
 * Basic subscription grant'ı uygular. Welcome content + idempotency row
 * zaten yazıldığı için DUPLICATE etmez. Plan seed güncel olmalı.
 */
async function grantBasicSubscriptionOnly(tx, userId) {
    const basicPlan = await tx.subscriptionPlan.findFirst({
        where: { storeProduct: { appleProductId: BASIC_APPLE_PRODUCT_ID } },
    });
    if (!basicPlan) {
        logger_1.default.warn('earlyUserReward.backfill.basicPlanMissing', {
            userId,
            productId: BASIC_APPLE_PRODUCT_ID,
            hint: 'Run seedStoreProducts + seedSubscriptionPlans.',
        });
        return;
    }
    const newSub = await tx.userSubscription.create({
        data: {
            userId,
            subscriptionPlanId: basicPlan.id,
            storeProductId: basicPlan.storeProductId,
            platform: client_1.PaymentProvider.APPLE,
            status: client_1.SubscriptionStatus.ACTIVE,
            startsAt: new Date(),
            expiresAt: null,
            isAutoRenewing: false,
        },
    });
    if (basicPlan.roleToAssignId) {
        await tx.userRole.upsert({
            where: { userId_roleId: { userId, roleId: basicPlan.roleToAssignId } },
            update: {},
            create: { userId, roleId: basicPlan.roleToAssignId },
        });
    }
    await (0, subscription_grant_service_1.grantTierRewards)(userId, 1, {
        reason: client_1.SubscriptionGrantReason.EARLY_ADOPTER,
        subscriptionId: newSub.id,
        monthIndex: 0,
    }, tx);
    logger_1.default.info('earlyUserReward.backfill.basicSubGranted', {
        userId,
        subscriptionId: newSub.id,
        subscriptionPlanId: basicPlan.id,
    });
}
//# sourceMappingURL=early-user-reward.service.js.map
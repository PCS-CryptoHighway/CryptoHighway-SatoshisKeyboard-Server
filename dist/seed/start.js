"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.startSeed = startSeed;
const client_1 = require("@prisma/client");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const refinement_config_seed_1 = require("./refinement-config.seed");
const notification_template_seed_1 = require("./notification-template.seed");
const prisma = new client_1.PrismaClient();
const userIdMap = new Map();
const roleIdMap = new Map();
const permissionIdMap = new Map();
const gameIdMap = new Map();
const categoryIdMap = new Map();
const itemIdMap = new Map();
const userItemIdMap = new Map();
const storeItemIdMap = new Map();
const storeProductIdMap = new Map();
function readSeed(fileName) {
    return JSON.parse(fs.readFileSync(path.resolve(__dirname, fileName), 'utf-8'));
}
function mappedId(map, sourceId) {
    return map.get(sourceId) ?? sourceId;
}
function asJson(value) {
    return value;
}
function parseFirebaseUidMap() {
    const raw = process.env.DEV_SEED_FIREBASE_UID_MAP;
    if (!raw)
        return {};
    try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object')
            return {};
        return parsed;
    }
    catch (error) {
        console.warn('[seed] DEV_SEED_FIREBASE_UID_MAP parse edilemedi, override uygulanmadi.', error);
        return {};
    }
}
function applyFirebaseUserOverrides(users) {
    const uidMap = parseFirebaseUidMap();
    if (!Object.keys(uidMap).length)
        return users;
    return users.map(user => {
        const overrideId = uidMap[user.id] ?? uidMap[user.email] ?? uidMap[user.username];
        return overrideId ? { ...user, id: overrideId } : user;
    });
}
async function seedRoles() {
    const roles = readSeed('role.seed.json');
    for (const role of roles) {
        const existingById = await prisma.role.findUnique({ where: { id: role.id } });
        if (existingById) {
            roleIdMap.set(role.id, existingById.id);
            continue;
        }
        const existingByName = await prisma.role.findUnique({ where: { name: role.name } });
        if (existingByName) {
            roleIdMap.set(role.id, existingByName.id);
            continue;
        }
        const created = await prisma.role.create({
            data: {
                id: role.id,
                name: role.name,
                status: role.status ?? 'ACTIVE',
            },
        });
        roleIdMap.set(role.id, created.id);
    }
}
async function seedPermissions() {
    const permissions = readSeed('permission.seed.json');
    for (const permission of permissions) {
        const existingById = await prisma.permission.findUnique({ where: { id: permission.id } });
        if (existingById) {
            permissionIdMap.set(permission.id, existingById.id);
            continue;
        }
        const existingByComposite = await prisma.permission.findUnique({
            where: {
                resourceName_action: {
                    resourceName: permission.resourceName,
                    action: permission.action,
                },
            },
        });
        if (existingByComposite) {
            permissionIdMap.set(permission.id, existingByComposite.id);
            continue;
        }
        const created = await prisma.permission.create({
            data: {
                id: permission.id,
                resourceName: permission.resourceName,
                action: permission.action,
            },
        });
        permissionIdMap.set(permission.id, created.id);
    }
}
async function seedRolePermissions() {
    const rolePermissions = readSeed('rolepermission.seed.json');
    for (const rp of rolePermissions) {
        const roleId = mappedId(roleIdMap, rp.roleId);
        const permissionId = mappedId(permissionIdMap, rp.permissionId);
        const roleExists = await prisma.role.findUnique({ where: { id: roleId } });
        const permissionExists = await prisma.permission.findUnique({ where: { id: permissionId } });
        if (!roleExists || !permissionExists)
            continue;
        await prisma.rolePermission.upsert({
            where: {
                roleId_permissionId: { roleId, permissionId },
            },
            update: {},
            create: { roleId, permissionId },
        });
    }
}
async function seedUsers() {
    const rawUsers = readSeed('user.seed.json');
    const users = applyFirebaseUserOverrides(rawUsers);
    for (const user of users) {
        const existingById = await prisma.user.findUnique({ where: { id: user.id } });
        if (existingById) {
            userIdMap.set(user.id, existingById.id);
            continue;
        }
        const existingByEmail = await prisma.user.findUnique({ where: { email: user.email } });
        if (existingByEmail) {
            userIdMap.set(user.id, existingByEmail.id);
            continue;
        }
        const existingByUsername = await prisma.user.findUnique({ where: { username: user.username } });
        if (existingByUsername) {
            userIdMap.set(user.id, existingByUsername.id);
            continue;
        }
        const created = await prisma.user.create({
            data: {
                id: user.id,
                username: user.username,
                email: user.email,
                name: user.name ?? null,
                identities: asJson(user.identities ?? {}),
                provider: user.provider ?? 'password',
                platform: user.platform ?? 'IOS',
                avatarUrl: user.avatarUrl ?? null,
                isVerified: user.isVerified ?? true,
                isSuspended: user.isSuspended ?? false,
                isBot: user.isBot ?? false,
                status: user.status ?? 'ACTIVE',
            },
        });
        userIdMap.set(user.id, created.id);
    }
}
async function seedUserRoles() {
    const userRoles = readSeed('userrole.seed.json');
    for (const ur of userRoles) {
        const userId = mappedId(userIdMap, ur.userId);
        const roleId = mappedId(roleIdMap, ur.roleId);
        const userExists = await prisma.user.findUnique({ where: { id: userId } });
        const roleExists = await prisma.role.findUnique({ where: { id: roleId } });
        if (!userExists || !roleExists)
            continue;
        await prisma.userRole.upsert({
            where: { userId_roleId: { userId, roleId } },
            update: {},
            create: { userId, roleId },
        });
    }
}
async function seedGames() {
    const games = readSeed('game.seed.json');
    for (const game of games) {
        const existingById = await prisma.game.findUnique({ where: { id: game.id } });
        if (existingById) {
            // Sync name/slug if seed changed
            await prisma.game.update({
                where: { id: existingById.id },
                data: { name: game.name, slug: game.slug, description: game.description },
            });
            gameIdMap.set(game.id, existingById.id);
            continue;
        }
        const existingByCode = await prisma.game.findUnique({ where: { gameCode: game.gameCode } });
        if (existingByCode) {
            await prisma.game.update({
                where: { id: existingByCode.id },
                data: { name: game.name, slug: game.slug, description: game.description },
            });
            gameIdMap.set(game.id, existingByCode.id);
            continue;
        }
        if (game.slug) {
            const existingBySlug = await prisma.game.findUnique({ where: { slug: game.slug } });
            if (existingBySlug) {
                gameIdMap.set(game.id, existingBySlug.id);
                continue;
            }
        }
        const created = await prisma.game.create({
            data: {
                ...game,
                status: game.status ?? 'ACTIVE',
            },
        });
        gameIdMap.set(game.id, created.id);
    }
}
async function seedCategories() {
    const categories = readSeed('category.seed.json');
    for (const category of categories) {
        const gameId = category.gameId ? mappedId(gameIdMap, category.gameId) : null;
        const existingById = await prisma.category.findUnique({ where: { id: category.id } });
        if (existingById) {
            categoryIdMap.set(category.id, existingById.id);
            continue;
        }
        const existingByName = await prisma.category.findUnique({ where: { name: category.name } });
        if (existingByName) {
            categoryIdMap.set(category.id, existingByName.id);
            continue;
        }
        const created = await prisma.category.create({
            data: {
                id: category.id,
                name: category.name,
                gameId,
            },
        });
        categoryIdMap.set(category.id, created.id);
    }
}
async function seedItems() {
    const items = readSeed('item.seed.json');
    for (const item of items) {
        const gameId = item.gameId ? mappedId(gameIdMap, item.gameId) : null;
        const categoryId = item.categoryId ? mappedId(categoryIdMap, item.categoryId) : null;
        const parentId = item.parentId ? mappedId(itemIdMap, item.parentId) : null;
        const existingById = await prisma.item.findUnique({ where: { id: item.id } });
        if (existingById) {
            // Sync name/desc/itemCode if seed changed
            await prisma.item.update({
                where: { id: existingById.id },
                data: { name: item.name, description: item.description, itemCode: item.itemCode },
            });
            itemIdMap.set(item.id, existingById.id);
            continue;
        }
        const existingByCode = await prisma.item.findUnique({ where: { itemCode: item.itemCode } });
        if (existingByCode) {
            await prisma.item.update({
                where: { id: existingByCode.id },
                data: { name: item.name, description: item.description },
            });
            itemIdMap.set(item.id, existingByCode.id);
            continue;
        }
        const created = await prisma.item.create({
            data: {
                id: item.id,
                name: item.name,
                imageUrl: item.imageUrl,
                itemCode: item.itemCode,
                description: item.description,
                status: item.status ?? 'ACTIVE',
                consumable: item.consumable ?? false,
                metadata: item.metadata != null ? asJson(item.metadata) : undefined,
                gameId,
                categoryId,
                parentId,
            },
        });
        itemIdMap.set(item.id, created.id);
    }
}
async function seedMasterItems() {
    const lfaGame = await prisma.game.findFirst({ where: { gameCode: 'LFA' } });
    const masterItems = [
        {
            itemCode: 'APS_MASTER',
            name: 'APSMaster',
            description: 'Amplifies damage based on your current APS. Limit equals item level.',
            imageUrl: 'https://cdn-icons-png.flaticon.com/512/10433/10433055.png',
        },
        {
            itemCode: 'OMEGATSU_MASTER',
            name: 'OmegatsuMaster',
            description: 'Multiplies damage during Omegatsu boss phase. Level determines multiplier.',
            imageUrl: 'https://cdn-icons-png.flaticon.com/512/10433/10433060.png',
        },
        {
            itemCode: 'FIRE_MASTER',
            name: 'FireMaster',
            description: 'Every 10 APS drops a fire charge. Each charge deals auto-combo damage every 0.1s. 100s lifetime.',
            imageUrl: 'https://cdn-icons-png.flaticon.com/512/785/785116.png',
        },
    ];
    for (const item of masterItems) {
        await prisma.item.upsert({
            where: { itemCode: item.itemCode },
            update: {},
            create: { ...item, status: 'ACTIVE', consumable: false, gameId: lfaGame?.id ?? null },
        });
    }
}
async function seedUserItems() {
    const userItems = readSeed('useritem.seed.json');
    for (const userItem of userItems) {
        const userId = mappedId(userIdMap, userItem.userId);
        const itemId = mappedId(itemIdMap, userItem.itemId);
        const level = userItem.level ?? 0;
        const userExists = await prisma.user.findUnique({ where: { id: userId } });
        const itemExists = await prisma.item.findUnique({ where: { id: itemId } });
        if (!userExists || !itemExists)
            continue;
        const existingById = await prisma.userItem.findUnique({ where: { id: userItem.id } });
        if (existingById) {
            userItemIdMap.set(userItem.id, existingById.id);
            continue;
        }
        const existingByComposite = await prisma.userItem.findUnique({
            where: {
                user_item_unique_user_item: {
                    userId,
                    itemId,
                    level,
                },
            },
        });
        if (existingByComposite) {
            userItemIdMap.set(userItem.id, existingByComposite.id);
            continue;
        }
        const created = await prisma.userItem.create({
            data: {
                id: userItem.id,
                userId,
                itemId,
                quantity: userItem.quantity ?? 1,
                level,
            },
        });
        userItemIdMap.set(userItem.id, created.id);
    }
}
async function seedStoreItems() {
    const storeItems = readSeed('storeitem.seed.json');
    for (const storeItem of storeItems) {
        const userItemId = mappedId(userItemIdMap, storeItem.userItemId);
        const sellerId = mappedId(userIdMap, storeItem.sellerId);
        const itemId = mappedId(itemIdMap, storeItem.itemId);
        const sellerExists = await prisma.user.findUnique({ where: { id: sellerId } });
        const itemExists = await prisma.item.findUnique({ where: { id: itemId } });
        const userItemExists = await prisma.userItem.findUnique({ where: { id: userItemId } });
        if (!sellerExists || !itemExists || !userItemExists)
            continue;
        const existing = await prisma.storeItem.findUnique({ where: { id: storeItem.id } });
        if (existing) {
            storeItemIdMap.set(storeItem.id, existing.id);
            continue;
        }
        const created = await prisma.storeItem.create({
            data: {
                id: storeItem.id,
                userItemId,
                sellerId,
                currency: storeItem.currency,
                price: storeItem.price,
                itemId,
                name: storeItem.name,
                description: storeItem.description,
                imageUrl: storeItem.imageUrl,
                note: storeItem.note ?? null,
                createdAt: storeItem.createdAt ? new Date(storeItem.createdAt) : undefined,
                status: storeItem.status ?? 'ACTIVE',
                quantity: storeItem.quantity ?? 1,
            },
        });
        storeItemIdMap.set(storeItem.id, created.id);
    }
}
async function seedUserItemReservations() {
    const reservations = readSeed('user-item-reservation.seed.json');
    for (const reservation of reservations) {
        const userId = mappedId(userIdMap, reservation.userId);
        const itemId = mappedId(itemIdMap, reservation.itemId);
        const userItemId = mappedId(userItemIdMap, reservation.userItemId);
        const storeItemId = mappedId(storeItemIdMap, reservation.storeItemId);
        const userExists = await prisma.user.findUnique({ where: { id: userId } });
        const itemExists = await prisma.item.findUnique({ where: { id: itemId } });
        const userItemExists = await prisma.userItem.findUnique({ where: { id: userItemId } });
        const storeItemExists = await prisma.storeItem.findUnique({ where: { id: storeItemId } });
        if (!userExists || !itemExists || !userItemExists || !storeItemExists)
            continue;
        const existingById = await prisma.userItemReservation.findUnique({ where: { id: reservation.id } });
        if (existingById)
            continue;
        const existingByStoreItem = await prisma.userItemReservation.findUnique({
            where: { storeItemId },
        });
        if (existingByStoreItem)
            continue;
        await prisma.userItemReservation.create({
            data: {
                id: reservation.id,
                userId,
                itemId,
                userItemId,
                storeItemId,
                quantity: reservation.quantity,
                consumedQuantity: reservation.consumedQuantity ?? 0,
                status: reservation.status ?? 'ACTIVE',
            },
        });
    }
}
async function seedStoreProducts() {
    const storeProducts = readSeed('storeproduct.seed.json');
    for (const storeProduct of storeProducts) {
        const existingById = await prisma.storeProduct.findUnique({ where: { id: storeProduct.id } });
        if (existingById) {
            storeProductIdMap.set(storeProduct.id, existingById.id);
            continue;
        }
        const existingByGoogle = await prisma.storeProduct.findUnique({
            where: { googleProductId: storeProduct.googleProductId },
        });
        if (existingByGoogle) {
            storeProductIdMap.set(storeProduct.id, existingByGoogle.id);
            continue;
        }
        const existingByApple = await prisma.storeProduct.findUnique({
            where: { appleProductId: storeProduct.appleProductId },
        });
        if (existingByApple) {
            storeProductIdMap.set(storeProduct.id, existingByApple.id);
            continue;
        }
        const created = await prisma.storeProduct.create({
            data: {
                id: storeProduct.id,
                internalId: storeProduct.internalId ?? null,
                googleProductId: storeProduct.googleProductId,
                appleProductId: storeProduct.appleProductId,
                productType: storeProduct.productType ?? 'CONSUMABLE',
                managementName: storeProduct.managementName ?? null,
                status: storeProduct.status ?? 'ACTIVE',
                priceTier: storeProduct.priceTier,
                defaultPrice: storeProduct.defaultPrice ?? 0,
                defaultPriceCurrency: storeProduct.defaultPriceCurrency ?? 'P1X',
            },
        });
        storeProductIdMap.set(storeProduct.id, created.id);
    }
}
async function seedTopUps() {
    const topups = readSeed('topup.seed.json');
    for (const topup of topups) {
        const storeProductId = mappedId(storeProductIdMap, topup.storeProductId);
        const storeProductExists = await prisma.storeProduct.findUnique({ where: { id: storeProductId } });
        if (!storeProductExists)
            continue;
        const existingById = await prisma.topUp.findUnique({ where: { id: topup.id } });
        if (existingById)
            continue;
        const existingByStoreProduct = await prisma.topUp.findUnique({ where: { storeProductId } });
        if (existingByStoreProduct)
            continue;
        await prisma.topUp.create({
            data: {
                id: topup.id,
                storeProductId,
                currency: topup.currency,
                amount: topup.amount,
            },
        });
    }
}
async function seedConfigurations() {
    const configurations = [
        {
            key: 'market.deployment.expiration.defaultMinutes',
            data: { value: 60, source: 'seed', description: 'Default market order expiry (minutes)' },
        },
        {
            key: 'memoryCore.autoDistribution.enabled',
            data: { value: false, source: 'seed', description: 'Enable automatic pool distribution' },
        },
        {
            key: 'leaderboard.rewards.enabled',
            data: { value: true, source: 'seed', description: 'Enable leaderboard reward jobs' },
        },
    ];
    for (const config of configurations) {
        await prisma.configuration.upsert({
            where: { key: config.key },
            update: {},
            create: {
                key: config.key,
                data: asJson(config.data),
            },
        });
    }
}
async function seedLeaderboardRewards() {
    const configs = readSeed('leaderboard-rewards.seed.json');
    for (const cfg of configs) {
        const existing = await prisma.leaderboardRewardConfig.findUnique({
            where: {
                leaderboardId_periodType: {
                    leaderboardId: cfg.leaderboardId,
                    periodType: cfg.periodType,
                },
            },
        });
        if (existing) {
            continue;
        }
        await prisma.leaderboardRewardConfig.create({
            data: {
                leaderboardId: cfg.leaderboardId,
                periodType: cfg.periodType,
                isActive: cfg.isActive,
                tiers: {
                    createMany: {
                        data: cfg.tiers.map(t => ({
                            minRank: t.minRank,
                            maxRank: t.maxRank,
                            rewards: t.rewards,
                        })),
                    },
                },
            },
        });
    }
}
async function seedSignals() {
    const signalId = 'seed-signal-1';
    const existingSignal = await prisma.mission.findUnique({ where: { id: signalId } });
    if (!existingSignal) {
        await prisma.mission.create({
            data: {
                id: signalId,
                truePositionLabel: 'ATTACK',
                currentMarket: 'BULLISH',
                marketTrend: 'UPTREND',
                trendValue: 0.72,
                mediumTermProbability: 'HIGH',
                mtpiValue: 0.68,
                longTermProbability: 'MEDIUM',
                ltpiValue: 0.55,
                description: 'Development signal snapshot for integration tests.',
            },
        });
    }
    const assets = [
        { symbol: 'BTCUSD', percentage: 55 },
        { symbol: 'ETHUSD', percentage: 30 },
        { symbol: 'SOLUSD', percentage: 15 },
    ];
    for (const asset of assets) {
        const existingAsset = await prisma.missionAsset.findFirst({
            where: {
                missionId: signalId,
                symbol: asset.symbol,
            },
        });
        if (!existingAsset) {
            await prisma.missionAsset.create({
                data: {
                    missionId: signalId,
                    symbol: asset.symbol,
                    percentage: asset.percentage,
                },
            });
        }
    }
}
async function seedTradePairs() {
    const pairs = [
        {
            id: 'tradepair-gold-usd',
            baseItemSeedId: 'item-gold',
            quoteAsset: 'P1X',
            quoteItemSeedId: null,
            minQuantity: 1,
            pricePrecision: 2,
        },
        {
            id: 'tradepair-item1-usd',
            baseItemSeedId: 'item-1',
            quoteAsset: 'P1X',
            quoteItemSeedId: null,
            minQuantity: 1,
            pricePrecision: 2,
        },
    ];
    for (const pair of pairs) {
        const baseItemId = mappedId(itemIdMap, pair.baseItemSeedId);
        const quoteItemId = pair.quoteItemSeedId ? mappedId(itemIdMap, pair.quoteItemSeedId) : null;
        const baseItemExists = await prisma.item.findUnique({ where: { id: baseItemId } });
        if (!baseItemExists)
            continue;
        const existingById = await prisma.techNetwork.findUnique({ where: { id: pair.id } });
        if (existingById)
            continue;
        const existingByComposite = await prisma.techNetwork.findFirst({
            where: {
                baseItemId,
                quoteAsset: pair.quoteAsset,
                quoteItemId,
            },
        });
        if (existingByComposite)
            continue;
        await prisma.techNetwork.create({
            data: {
                id: pair.id,
                baseItemId,
                quoteAsset: pair.quoteAsset,
                quoteItemId,
                minQuantity: pair.minQuantity,
                pricePrecision: pair.pricePrecision,
            },
        });
    }
}
async function seedCaravanItems() {
    const caravanItems = [
        {
            id: 'caravan-seed-1',
            storeProductSeedId: 'store-product-004',
            itemSeedId: 'item-4',
            startsAt: '2026-01-01T00:00:00.000Z',
            endsAt: '2026-12-31T23:59:59.000Z',
            status: 'ACTIVE',
        },
        {
            id: 'caravan-seed-2',
            storeProductSeedId: 'store-product-005',
            itemSeedId: 'item-5',
            startsAt: '2026-01-01T00:00:00.000Z',
            endsAt: '2026-12-31T23:59:59.000Z',
            status: 'ACTIVE',
        },
    ];
    for (const caravanItem of caravanItems) {
        const storeProductId = mappedId(storeProductIdMap, caravanItem.storeProductSeedId);
        const itemId = mappedId(itemIdMap, caravanItem.itemSeedId);
        const startsAt = new Date(caravanItem.startsAt);
        const endsAt = new Date(caravanItem.endsAt);
        const storeProductExists = await prisma.storeProduct.findUnique({ where: { id: storeProductId } });
        const itemExists = await prisma.item.findUnique({ where: { id: itemId } });
        if (!storeProductExists || !itemExists)
            continue;
        const existingById = await prisma.caravanItem.findUnique({ where: { id: caravanItem.id } });
        if (existingById)
            continue;
        const existingByComposite = await prisma.caravanItem.findFirst({
            where: {
                itemId,
                startsAt,
                endsAt,
            },
        });
        if (existingByComposite)
            continue;
        await prisma.caravanItem.create({
            data: {
                id: caravanItem.id,
                storeProductId,
                itemId,
                startsAt,
                endsAt,
                status: caravanItem.status,
            },
        });
    }
}
async function seedSubscriptionPlans() {
    // LFA launch: 4 tier subscription + 1 VIP lifetime. Her tier, ASC'deki
    // karşı productId'ye bağlı storeProduct'a link'lenir. purchaseSubscription
    // servisi storeProduct → subscriptionPlan relation'ı üzerinden plan'ı bulur.
    // Link eksikse 400 "Store product has no subscription plan" atar → Apple
    // para alır, backend reddeder = gerçek revenue leak. Bu yüzden storeProductId
    // set edilmeden plan create edilmiyor.
    const plans = [
        {
            id: 'subscription-basic',
            name: 'Basic Monthly',
            duration: 'MONTHLY',
            roleSeedId: 'role-user',
            storeProductSeedId: 'store-product-004', // com.cryptohighway.sub.basic
            tierLevel: 1,
        },
        {
            id: 'subscription-premium',
            name: 'Premium Monthly',
            duration: 'MONTHLY',
            roleSeedId: 'role-user',
            storeProductSeedId: 'store-product-005', // com.cryptohighway.sub.premium
            tierLevel: 2,
        },
        {
            id: 'subscription-pro',
            name: 'Pro Monthly',
            duration: 'MONTHLY',
            roleSeedId: 'role-user',
            storeProductSeedId: 'store-product-006', // com.cryptohighway.sub.pro
            tierLevel: 3,
        },
        {
            id: 'subscription-ultimate',
            name: 'Ultimate Monthly',
            duration: 'MONTHLY',
            roleSeedId: 'role-user',
            storeProductSeedId: 'store-product-007', // com.cryptohighway.sub.ultimate
            tierLevel: 4,
        },
        {
            id: 'subscription-vip-lifetime',
            name: 'VIP Lifetime',
            duration: 'LIFETIME',
            roleSeedId: 'role-super-admin',
            storeProductSeedId: null,
            tierLevel: 99,
        },
    ];
    for (const plan of plans) {
        const roleToAssignId = mappedId(roleIdMap, plan.roleSeedId);
        const roleExists = await prisma.role.findUnique({ where: { id: roleToAssignId } });
        if (!roleExists)
            continue;
        // Linked storeProduct zorunlu (VIP lifetime hariç) — aksi halde purchase akışı kırılır.
        let storeProductId = null;
        if (plan.storeProductSeedId) {
            const mappedStoreProductId = storeProductIdMap.get(plan.storeProductSeedId);
            if (!mappedStoreProductId) {
                // StoreProduct seed'i çalışmamış; sessiz skip etmek revenue leak yaratır.
                console.warn(`[seed] subscriptionPlan ${plan.id} skipped: storeProduct ${plan.storeProductSeedId} not found. ` +
                    `Run seedStoreProducts first.`);
                continue;
            }
            storeProductId = mappedStoreProductId;
        }
        const existingById = await prisma.subscriptionPlan.findUnique({ where: { id: plan.id } });
        if (existingById) {
            // Mevcut plan'ın storeProductId'si boşsa yama at — eski seed'den kalan kayıtları düzeltir.
            if (storeProductId && !existingById.storeProductId) {
                await prisma.subscriptionPlan.update({
                    where: { id: plan.id },
                    data: { storeProductId },
                });
            }
            continue;
        }
        const existingByName = await prisma.subscriptionPlan.findFirst({ where: { name: plan.name } });
        if (existingByName) {
            if (storeProductId && !existingByName.storeProductId) {
                await prisma.subscriptionPlan.update({
                    where: { id: existingByName.id },
                    data: { storeProductId },
                });
            }
            continue;
        }
        await prisma.subscriptionPlan.create({
            data: {
                id: plan.id,
                name: plan.name,
                duration: plan.duration,
                roleToAssignId,
                storeProductId,
                tierLevel: plan.tierLevel,
            },
        });
    }
}
async function seedUserNotificationPreferences() {
    const seededUserIds = Array.from(new Set(userIdMap.values()));
    for (const userId of seededUserIds) {
        await prisma.userNotificationPreference.upsert({
            where: { userId },
            update: {},
            create: {
                userId,
                pushEnabled: true,
                locale: 'tr-TR',
                timezone: 'Europe/Istanbul',
            },
        });
    }
}
async function seedRewardCampaigns() {
    const campaignSeed = {
        id: 'reward-campaign-new-user-daily',
        name: 'New User Daily Starter',
        type: 'NEW_USER_DAILY',
        isActive: true,
        durationDays: 7,
        totalPotentialRewardUsd: 70,
        description: 'Daily onboarding reward campaign for development environment.',
        rewards: [{ currency: 'P1X', amount: 10 }],
    };
    const existingById = await prisma.rewardCampaign.findUnique({ where: { id: campaignSeed.id } });
    let campaignId = campaignSeed.id;
    if (!existingById) {
        const existingByName = await prisma.rewardCampaign.findFirst({
            where: { name: campaignSeed.name },
        });
        if (existingByName) {
            campaignId = existingByName.id;
        }
        else {
            const created = await prisma.rewardCampaign.create({
                data: {
                    id: campaignSeed.id,
                    name: campaignSeed.name,
                    type: campaignSeed.type,
                    isActive: campaignSeed.isActive,
                    durationDays: campaignSeed.durationDays,
                    totalPotentialRewardUsd: campaignSeed.totalPotentialRewardUsd,
                    description: campaignSeed.description,
                    rewards: asJson(campaignSeed.rewards),
                },
            });
            campaignId = created.id;
        }
    }
    const dailyTasks = [
        {
            id: 'reward-task-day-1',
            dayIndex: 1,
            taskType: 'LOGIN_ONCE',
            rewardUsd: 10,
            taskParams: { minLogins: 1 },
        },
        {
            id: 'reward-task-day-2',
            dayIndex: 2,
            taskType: 'CREATE_ORDER_AT_LEAST_N',
            rewardUsd: 10,
            taskParams: { minOrders: 1 },
        },
        {
            id: 'reward-task-day-3',
            dayIndex: 3,
            taskType: 'APPLY_SIGNAL_ONCE',
            rewardUsd: 10,
            taskParams: { minSignals: 1 },
        },
    ];
    for (const task of dailyTasks) {
        await prisma.rewardDailyTask.upsert({
            where: {
                campaignId_dayIndex: {
                    campaignId,
                    dayIndex: task.dayIndex,
                },
            },
            update: {},
            create: {
                id: task.id,
                campaignId,
                dayIndex: task.dayIndex,
                taskType: task.taskType,
                rewardUsd: task.rewardUsd,
                taskParams: asJson(task.taskParams),
            },
        });
    }
}
async function seedAppInfo() {
    const appInfoRows = [
        { platform: 'IOS', minVersion: '1.0.0', currentVersion: '1.0.0' },
        { platform: 'ANDROID', minVersion: '1.0.0', currentVersion: '1.0.0' },
        { platform: 'WEB', minVersion: '1.0.0', currentVersion: '1.0.0' },
    ];
    for (const appInfo of appInfoRows) {
        const existing = await prisma.appInfo.findFirst({ where: { platform: appInfo.platform } });
        if (!existing) {
            await prisma.appInfo.create({
                data: appInfo,
            });
        }
    }
}
async function ensureMemoryCorePoolState(memoryCoreId) {
    const defaultDistributions = {
        MAIN: 100,
        ACTIVITY: 0,
        TERMINAL: 0,
        MARKET: 0,
    };
    for (const pool of Object.values(client_1.MemoryCorePool)) {
        await prisma.memoryCorePoolBalance.upsert({
            where: { memoryCoreId_pool: { memoryCoreId, pool } },
            update: {},
            create: {
                memoryCoreId,
                pool,
                p1xBalance: 0,
                p1xReserved: 0,
            },
        });
        await prisma.memoryCoreDistribution.upsert({
            where: { memoryCoreId_pool: { memoryCoreId, pool } },
            update: {},
            create: {
                memoryCoreId,
                pool,
                percentage: defaultDistributions[pool],
            },
        });
    }
}
async function seedMemoryCores() {
    const memoryCores = readSeed('memoryCore.seed.json');
    for (const memoryCore of memoryCores) {
        const userId = mappedId(userIdMap, memoryCore.userId);
        const userExists = await prisma.user.findUnique({ where: { id: userId } });
        if (!userExists)
            continue;
        const existingById = await prisma.memoryCore.findUnique({ where: { id: memoryCore.id } });
        if (existingById) {
            await ensureMemoryCorePoolState(existingById.id);
            continue;
        }
        const existingByUser = await prisma.memoryCore.findUnique({ where: { userId } });
        if (existingByUser) {
            await ensureMemoryCorePoolState(existingByUser.id);
            continue;
        }
        const created = await prisma.memoryCore.create({
            data: {
                id: memoryCore.id,
                userId,
                mode: memoryCore.mode ?? 'CROSS',
                distributionType: memoryCore.distributionType ?? 'MANUAL',
            },
        });
        await ensureMemoryCorePoolState(created.id);
    }
}
async function startSeed() {
    await seedRoles();
    await seedPermissions();
    await seedRolePermissions();
    await seedConfigurations();
    await (0, refinement_config_seed_1.seedRefinementConfig)();
    console.log('[OK] 19. Refinement config added / verified');
    await seedLeaderboardRewards();
    console.log('[OK] 20. Leaderboard Reward configs verified');
    await seedUsers();
    await seedUserRoles();
    await seedUserNotificationPreferences();
    await seedGames();
    await seedCategories();
    await seedItems();
    await seedMasterItems();
    await seedTradePairs();
    await seedStoreProducts();
    await seedTopUps();
    await seedCaravanItems();
    await seedSubscriptionPlans();
    await seedUserItems();
    await seedStoreItems();
    await seedUserItemReservations();
    await seedMemoryCores();
    await seedSignals();
    await (0, notification_template_seed_1.seedNotificationTemplates)(prisma);
    await seedRewardCampaigns();
    await seedAppInfo();
}
async function main() {
    const args = process.argv.slice(2);
    if (args.length > 0) {
        const seedType = args[0];
        console.log(`[SEED] Running specific seed: ${seedType}`);
        switch (seedType) {
            case 'notifications':
            case 'notification-templates':
                await (0, notification_template_seed_1.seedNotificationTemplates)(prisma);
                console.log('[OK] Notification Templates seeded.');
                break;
            case 'leaderboard':
            case 'leaderboard-rewards':
                await seedLeaderboardRewards();
                console.log('[OK] Leaderboard Rewards seeded.');
                break;
            case 'campaigns':
            case 'reward-campaigns':
                await seedRewardCampaigns();
                console.log('[OK] Reward Campaigns seeded.');
                break;
            case 'refinement':
                await (0, refinement_config_seed_1.seedRefinementConfig)();
                console.log('[OK] Refinement config seeded.');
                break;
            // Add more specific seeds here as needed
            default:
                console.log(`[ERROR] Unknown seed type: ${seedType}`);
                console.log('Available specific seeds: notifications, leaderboard, campaigns, refinement');
                process.exit(1);
        }
    }
    else {
        // Run all seeds if no specific argument is provided
        await startSeed();
    }
}
main()
    .catch((error) => {
    console.error('Seed islemi sirasinda hata olustu:', error);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=start.js.map
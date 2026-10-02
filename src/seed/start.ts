import { Prisma, PrismaClient, MemoryCorePool } from '@prisma/client';
import sharedPrisma from '../core/config/db';
import { RewardTaskParams } from '../features/reward/reward.strategy.types';
import * as fs from 'fs';
import * as path from 'path';
import { seedRefinementConfig } from './refinement-config.seed';
import { seedStreakMilestones } from './streak-milestones.seed';
import { seedNotificationTemplates } from './notification-template.seed';
import { seedContentTranslations } from './content-translation.seed';
import { seedCoinEsyalari } from './coin-esyalari.seed';
import { seedSkItems } from './sk-items.seed';
import { seedSkGorevleri } from './sk-gorevler.seed';
import { LeaderboardPeriodType } from '@prisma/client';
import { SUBSCRIPTION_PLAN_SEEDS } from './subscription-plans';
import { kampanyaAciklamasi } from '../features/reward/campaign/kampanya-metni';
import {
  catalogUsdPrice,
  seedStatusFor,
} from '../features/store-product/catalog-prices.config';

type SeedUser = {
  id: string;
  username: string;
  email: string;
  name?: string | null;
  identities: Record<string, unknown>;
  provider?: string;
  platform?: string;
  avatarUrl?: string | null;
  isVerified?: boolean;
  status?: string;
  isSuspended?: boolean;
  isBot?: boolean;
};

// 🔴 KENDİ İSTEMCİSİ YOK — PAYLAŞILAN SINGLETON (2026-08-29).
// Kapatılmayan her `new PrismaClient()` süit boyunca bir Postgres
// bağlantısı tutar; `max_connections=100` tavanına varınca SUÇSUZ
// testler `too many clients` ile kırmızıya döner (ölçüldü: iki koşumda
// 18 ve 86 kırmızı, KURBANLAR FARKLI). Teardown zaten singleton'ı
// `$disconnect` ediyor — ikinci bir kapatma kapısı açılmaz.
const prisma = sharedPrisma;

const userIdMap = new Map<string, string>();
const roleIdMap = new Map<string, string>();
const permissionIdMap = new Map<string, string>();
const gameIdMap = new Map<string, string>();
const categoryIdMap = new Map<string, string>();
const itemIdMap = new Map<string, string>();
const userItemIdMap = new Map<string, string>();
const storeItemIdMap = new Map<string, string>();
const storeProductIdMap = new Map<string, string>();

function readSeed<T>(fileName: string): T[] {
  return JSON.parse(fs.readFileSync(path.resolve(__dirname, fileName), 'utf-8')) as T[];
}

function mappedId(map: Map<string, string>, sourceId: string): string {
  return map.get(sourceId) ?? sourceId;
}

function asJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function parseFirebaseUidMap(): Record<string, string> {
  const raw = process.env.DEV_SEED_FIREBASE_UID_MAP;
  if (!raw) return {};

  try {
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch (error) {
    console.warn(
      '[seed] DEV_SEED_FIREBASE_UID_MAP parse edilemedi, override uygulanmadi.',
      error,
    );
    return {};
  }
}

function applyFirebaseUserOverrides(users: SeedUser[]): SeedUser[] {
  const uidMap = parseFirebaseUidMap();
  if (!Object.keys(uidMap).length) return users;

  return users.map(user => {
    const overrideId = uidMap[user.id] ?? uidMap[user.email] ?? uidMap[user.username];
    return overrideId ? { ...user, id: overrideId } : user;
  });
}

async function seedRoles() {
  const roles = readSeed<Array<{ id: string; name: string; status?: string }>[number]>('role.seed.json');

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
  const permissions = readSeed<Array<{ id: string; resourceName: string; action: string }>[number]>(
    'permission.seed.json',
  );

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
  const rolePermissions = readSeed<Array<{ roleId: string; permissionId: string }>[number]>(
    'rolepermission.seed.json',
  );

  for (const rp of rolePermissions) {
    const roleId = mappedId(roleIdMap, rp.roleId);
    const permissionId = mappedId(permissionIdMap, rp.permissionId);

    const roleExists = await prisma.role.findUnique({ where: { id: roleId } });
    const permissionExists = await prisma.permission.findUnique({ where: { id: permissionId } });
    if (!roleExists || !permissionExists) continue;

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
  const rawUsers = readSeed<SeedUser>('user.seed.json');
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
  const userRoles = readSeed<Array<{ userId: string; roleId: string }>[number]>('userrole.seed.json');

  for (const ur of userRoles) {
    const userId = mappedId(userIdMap, ur.userId);
    const roleId = mappedId(roleIdMap, ur.roleId);

    const userExists = await prisma.user.findUnique({ where: { id: userId } });
    const roleExists = await prisma.role.findUnique({ where: { id: roleId } });
    if (!userExists || !roleExists) continue;

    await prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId } },
      update: {},
      create: { userId, roleId },
    });
  }
}

export async function seedGames() {
  const games = readSeed<
    Array<{
      id: string;
      name: string;
      description: string;
      status?: string;
      icon: string;
      gameCode: string;
      slug?: string | null;
    }>[number]
  >('game.seed.json');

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

export async function seedCategories() {
  const categories = readSeed<Array<{ id: string; gameId?: string | null; name: string }>[number]>(
    'category.seed.json',
  );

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

export async function seedItems() {
  const items = readSeed<
    Array<{
      id: string;
      gameId?: string | null;
      categoryId?: string | null;
      parentId?: string | null;
      name: string;
      imageUrl: string;
      itemCode: string;
      description: string;
      status?: string;
      consumable?: boolean;
      metadata?: Record<string, unknown> | null;
    }>[number]
  >('item.seed.json');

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

export async function seedMasterItems() {
  const lfaGame = await prisma.game.findFirst({ where: { gameCode: 'LFA' } });
  // T0-7 (2026-08-08): ULTIMATE_MASTER ve iki refinement scroll'u buraya
  // taşındı. Eskiden yalnız `master-items.seed.ts` dosyasındaydılar ve o
  // dosya HİÇBİR npm script'ine bağlı değildi — yeni ortam kurulduğunda
  // Ultimate abonelik grant'i "ULTIMATE_MASTER not found" ile ölüyordu
  // (canlıda elle onarılan üretim eksiğinin kök nedeni buydu) ve starter
  // pack + daily-return scroll'suz kalıyordu. Kanonik seed artık grant
  // kataloğunun İSTEDİĞİ her kodu üretir; `tests/seed/grant-catalog.test.ts`
  // bu sözleşmeyi config'lerden TÜRETEREK kilitler (elle liste yok).
  const masterItems = [
    {
      itemCode: 'APS_MASTER',
      name: 'APS Master',
      description: 'Amplifies damage based on your current APS. Limit equals item level.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/10433/10433055.png',
      consumable: false,
    },
    {
      itemCode: 'OMEGATSU_MASTER',
      name: 'Omegatsu Master',
      description: 'Multiplies damage during Omegatsu boss phase. Level determines multiplier.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/10433/10433060.png',
      consumable: false,
    },
    {
      itemCode: 'FIRE_MASTER',
      name: 'FireMaster',
      description: 'Every 10 APS drops a fire charge. Each charge deals auto-combo damage every 0.1s. 100s lifetime.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/785/785116.png',
      consumable: false,
    },
    {
      itemCode: 'ULTIMATE_MASTER',
      name: 'Ultimate Master',
      description: 'The supreme artifact for LFA. Massive USD multiplier on every claim.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/10433/10433048.png',
      consumable: false,
    },
    {
      itemCode: 'REFINEMENT_BOOST_SCROLL',
      name: 'Refinement Boost Scroll',
      description:
        'Increases the success chance of your next refinement attempt. Use up to 5 per try.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/3306/3306631.png',
      consumable: true,
    },
    {
      itemCode: 'REFINEMENT_COPY_SCROLL',
      name: 'Refinement Copy Scroll',
      description:
        'A special scroll that acts as a duplicate of the item you are refining. Required for Paragon levels.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/3306/3306640.png',
      consumable: true,
    },
  ];
  for (const item of masterItems) {
    await prisma.item.upsert({
      where: { itemCode: item.itemCode },
      update: {},
      create: { ...item, status: 'ACTIVE', gameId: lfaGame?.id ?? null },
    });
  }
  // SK (2.0) · M2 — SK_KEYBOARD · SK_MASTER · SK_COSMETIC · H2O (tek envanter).
  await seedSkItems(prisma);
  // SK · M2 S2-d — 6 SK görevi (cadence ONCE; bayrak arkasında).
  await seedSkGorevleri(prisma);
}

async function seedUserItems() {
  const userItems = readSeed<
    Array<{
      id: string;
      userId: string;
      itemId: string;
      quantity?: number;
      level?: number;
    }>[number]
  >('useritem.seed.json');

  for (const userItem of userItems) {
    const userId = mappedId(userIdMap, userItem.userId);
    const itemId = mappedId(itemIdMap, userItem.itemId);
    const level = userItem.level ?? 0;

    const userExists = await prisma.user.findUnique({ where: { id: userId } });
    const itemExists = await prisma.item.findUnique({ where: { id: itemId } });
    if (!userExists || !itemExists) continue;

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
        // Tohum verisi — köken AÇIKÇA yazılır (varsayılan bir karar değildir).
        origin: 'EARNED', acquisition: 'UNKNOWN',
      },
    });
    userItemIdMap.set(userItem.id, created.id);
  }
}

async function seedStoreItems() {
  const storeItems = readSeed<
    Array<{
      id: string;
      userItemId: string;
      sellerId: string;
      currency: 'P1X' | 'GOLD';
      price: string | number;
      itemId: string;
      name: string;
      description: string;
      imageUrl: string;
      note?: string | null;
      createdAt?: string;
      status?: 'ACTIVE' | 'SOLD' | 'CANCELLED';
      quantity?: number;
    }>[number]
  >('storeitem.seed.json');

  for (const storeItem of storeItems) {
    const userItemId = mappedId(userItemIdMap, storeItem.userItemId);
    const sellerId = mappedId(userIdMap, storeItem.sellerId);
    const itemId = mappedId(itemIdMap, storeItem.itemId);

    const sellerExists = await prisma.user.findUnique({ where: { id: sellerId } });
    const itemExists = await prisma.item.findUnique({ where: { id: itemId } });
    const userItemExists = await prisma.userItem.findUnique({ where: { id: userItemId } });
    if (!sellerExists || !itemExists || !userItemExists) continue;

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
  const reservations = readSeed<
    Array<{
      id: string;
      userId: string;
      itemId: string;
      userItemId: string;
      storeItemId: string;
      quantity: number;
      consumedQuantity?: number;
      status?: 'ACTIVE' | 'SOLDOUT' | 'CANCELLED';
    }>[number]
  >('user-item-reservation.seed.json');

  for (const reservation of reservations) {
    const userId = mappedId(userIdMap, reservation.userId);
    const itemId = mappedId(itemIdMap, reservation.itemId);
    const userItemId = mappedId(userItemIdMap, reservation.userItemId);
    const storeItemId = mappedId(storeItemIdMap, reservation.storeItemId);

    const userExists = await prisma.user.findUnique({ where: { id: userId } });
    const itemExists = await prisma.item.findUnique({ where: { id: itemId } });
    const userItemExists = await prisma.userItem.findUnique({ where: { id: userItemId } });
    const storeItemExists = await prisma.storeItem.findUnique({ where: { id: storeItemId } });
    if (!userExists || !itemExists || !userItemExists || !storeItemExists) continue;

    const existingById = await prisma.userItemReservation.findUnique({ where: { id: reservation.id } });
    if (existingById) continue;

    const existingByStoreItem = await prisma.userItemReservation.findUnique({
      where: { storeItemId },
    });
    if (existingByStoreItem) continue;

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
  const storeProducts = readSeed<
    Array<{
      id: string;
      internalId?: string | null;
      googleProductId: string;
      appleProductId: string;
      productType?: 'CONSUMABLE' | 'NON_CONSUMABLE' | 'SUBSCRIPTION';
      managementName?: string | null;
      status?: 'ACTIVE' | 'INACTIVE';
      priceTier: string;
      defaultPrice?: number;
      defaultPriceCurrency?: string;
    }>[number]
  >('storeproduct.seed.json');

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
        // 🔴 2026-08-12 — "FİYATI 0 OLAN AKTİF ÜRÜN" SINIFI BURADA DOĞUYORDU.
        // Eskiden varsayılanlar `ACTIVE` + `0` + `'P1X'` idi ve seed JSON'ında
        // bu üç alanın HİÇBİRİ yok — yani her yeni ortam, fiyatı sıfır olan
        // aktif ürünlerle doğuyordu; fiyat ancak ayrıca backfill script'i
        // koşulursa geliyordu. Prod'da bunun bir örneği hâlâ duruyor
        // (`com.cryptohighway.starter_pack`: ACTIVE, $0, P1X, sıfır referans)
        // ve ömür-boyu harcama hesabını sessizce aşağı çekiyordu.
        // Artık fiyat kataloğun kendisiyle birlikte doğar ve fiyatsız ürün
        // AKTİF olamaz (`catalog-prices.config.ts` tek gerçek kaynak).
        status: storeProduct.status ?? seedStatusFor(storeProduct.appleProductId),
        priceTier: storeProduct.priceTier,
        defaultPrice:
          storeProduct.defaultPrice ?? catalogUsdPrice(storeProduct.appleProductId) ?? 0,
        defaultPriceCurrency:
          storeProduct.defaultPriceCurrency ??
          (catalogUsdPrice(storeProduct.appleProductId) === null ? 'P1X' : 'USD'),
      },
    });
    storeProductIdMap.set(storeProduct.id, created.id);
  }
}

/**
 * PAKET KATALOĞU — kanonik seeder (2026-08-17).
 *
 * ═══ NEDEN VAR: T0-7 SINIFI, GELİR HATTINDA CANLI ════════════════════════
 * `PackDefinition`, `PurchaseScreen`in SATTIĞI şey. Ama bu tablo bugüne dek
 * hiçbir seeder tarafından doldurulmuyordu — tek doğum yerleri, hiçbir npm
 * script'ine bağlı OLMAYAN dört ayrı script'ti:
 *   scripts/seed-starter-pack.ts · scripts/seed-starter-pack-499.ts ·
 *   scripts/seed-founder-pack.ts · scripts/bind-season-2-premium.ts
 * Sonuç: taze bir ortamda (ya da DB geri yüklemesinde) paket katalogu BOŞ
 * doğuyor. Ve boş katalog kalkana "temiz" görünür — satılamayan ürün yoksa
 * ihlal de yok. Yedi modül bu tabloyu okuyor (`purchase.service` ·
 * `storefront-guard` · `offer-engine` · `store-offer` · `segment.service` …).
 *
 * Bu, planın kendi T0-7 dersinin birebir tekrarı: *"master-items.seed.ts
 * HİÇBİR npm script'ine bağlı değil — ULTIMATE_MASTER üretim eksiğinin kök
 * nedeni buydu; yeni ortam kurulsa aynı hata yeniden doğar."* Aynı sınıf,
 * bu kez PARA yolunda. Ve sınıf bir kez daha ısırmıştı:
 * `activate-t0-packs.ts` başlığı Sezon 1'in sessiz sıfırını tam bu şekilde
 * yazıyor — *"sezon SCHEDULED, premiumPackKey dolu, PackDefinition YOK."*
 *
 * ═══ 🔴 CREATE-ONLY — MEVCUT SATIRA ASLA DOKUNULMAZ ══════════════════════
 * `update: {}` bilinçlidir ve bu fonksiyonun en önemli satırıdır. `active`
 * alanı bir OPERASYON durumudur (açılış runbook'u çeviriyor). Seeder'ın onu
 * yazması demek: `npm run seed` koşan biri canlı bir ürünü karartabilir ya
 * da BİLEREK karanlık bir ürünü (Genesis, sezon premium'ları) satışa
 * açabilir. Seeder eksik satırı DOĞURUR, var olanı YÖNETMEZ.
 *
 * ═══ ÜÇ TEKİL ANAHTAR ════════════════════════════════════════════════════
 * `key` · `appleProductId` · `googleProductId` üçü de `@unique`. Yalnız
 * `key`e bakmak yetmez: aynı Apple kimliğini taşıyan bir satır varsa create
 * unique-constraint ile ÇÖKER. Üçü de denetlenir (`seedStoreProducts`
 * emsali).
 *
 * ═══ DEĞERLERİN KAYNAĞI (uydurma YOK) ════════════════════════════════════
 *  · starter_099 / starter_499 / genesis_founder / season_2__premium_pass
 *    → dört script'ten BİREBİR kopyalandı.
 *  · season_launch_1__premium_pass → repoda YARATICISI YOK (prod satırı repo
 *    dışında doğmuş). Apple kimliği `activate-t0-packs.ts:35` +
 *    `catalog-prices.config.ts:53`'te, fiyatı oradan ($4.99), yapısı S2
 *    kardeşiyle aynı. **Görünen adı S2 kardeşinden TÜRETİLDİ** — özgün metni
 *    yok. Create-only olduğu için prod'daki gerçek ad bu satırdan ETKİLENMEZ.
 */
async function seedPackDefinitions() {
  const packs = readSeed<
    Array<{
      key: string;
      appleProductId: string;
      googleProductId: string;
      name: string;
      description?: string | null;
      gold?: number;
      itemsJson?: unknown;
      priceUsd?: number;
      active?: boolean;
      founderWindowHours?: number | null;
    }>[number]
  >('packdefinition.seed.json');

  for (const pack of packs) {
    const mevcut = await prisma.packDefinition.findFirst({
      where: {
        OR: [
          { key: pack.key },
          { appleProductId: pack.appleProductId },
          { googleProductId: pack.googleProductId },
        ],
      },
      select: { key: true, active: true },
    });
    if (mevcut) {
      // Var olan satır KORUNUR — `active` dahil hiçbir alan yazılmaz.
      console.log(`  pack ${pack.key}: VAR (active=${mevcut.active}) — dokunulmadı`);
      continue;
    }
    const created = await prisma.packDefinition.create({
      data: {
        key: pack.key,
        appleProductId: pack.appleProductId,
        googleProductId: pack.googleProductId,
        name: pack.name,
        description: pack.description ?? null,
        gold: pack.gold ?? 0,
        itemsJson: asJson(pack.itemsJson ?? []),
        priceUsd: pack.priceUsd ?? 0,
        // Tohumdaki `active` AYNEN uygulanır: karanlık doğması gerekenler
        // (Genesis, sezon premium'ları) karanlık doğar.
        active: pack.active ?? false,
        founderWindowHours: pack.founderWindowHours ?? null,
      },
    });
    console.log(`  pack ${created.key}: YARATILDI (active=${created.active})`);
  }
}

async function seedTopUps() {
  const topups = readSeed<
    Array<{
      id: string;
      storeProductId: string;
      currency: string;
      /**
       * `null` = miktar HENÜZ KARARLAŞMADI (M2 · S2-e'de H2O kademeleri böyle
       * doğdu; miktarları `DERSLER.md` KARAR 20 ile yazıldı). Yer tutucu
       * miktar YAZILMAZ — 0 ya da uydurma bir sayı, fiyatı 0 olan aktif ürün
       * sınıfının ikizi olurdu (`catalog-prices.config.ts`). Satır yaratılmaz;
       * ürün satırı zaten `INACTIVE` doğar.
       */
      amount: string | number | null;
    }>[number]
  >('topup.seed.json');

  for (const topup of topups) {
    if (topup.amount === null || topup.amount === undefined) {
      console.log(`  topup ${topup.id}: miktar Reader'da (null) — satır YARATILMADI`);
      continue;
    }
    const storeProductId = mappedId(storeProductIdMap, topup.storeProductId);
    const storeProductExists = await prisma.storeProduct.findUnique({ where: { id: storeProductId } });
    if (!storeProductExists) continue;

    const existingById = await prisma.topUp.findUnique({ where: { id: topup.id } });
    if (existingById) continue;

    const existingByStoreProduct = await prisma.topUp.findUnique({ where: { storeProductId } });
    if (existingByStoreProduct) continue;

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
  const configs = readSeed<
    Array<{
      id: string;
      leaderboardId: string;
      periodType: LeaderboardPeriodType;
      isActive: boolean;
      tiers: Array<{
        minRank: number;
        maxRank: number;
        rewards: Record<string, unknown>[];
      }>;
    }>[number]
  >('leaderboard-rewards.seed.json');

  for (const cfg of configs) {
    const existing = await prisma.leaderboardRewardConfig.findUnique({
      where: {
        leaderboardId_periodType: {
          leaderboardId: cfg.leaderboardId,
          periodType: cfg.periodType,
        },
      },
    });

    // 🔴 CREATE-ONLY BİR SESSİZ KAYIP ÜRETİYORDU (2026-08-31).
    //
    // The Reader: *"insanlar gerçek rekabet haline giremiyor."* Sebep ölçüldü:
    // prod'daki 15 konfigürasyonun 15'i de `minRank:1, maxRank:1` — yani
    // ödül YALNIZ 1. sıraya. Tohum genişletildi ama seeder mevcut satıra
    // DOKUNMUYORDU ⇒ düzeltme canlıya **hiçbir zaman inmezdi** ve kimse fark
    // etmezdi: seed "başarılı" koşar, sayı değişmez.
    //
    // ⚠ AMA KÖR BİR ÜZERİNE-YAZMA DA YANLIŞ OLURDU: elle yapılmış bir
    // LiveOps ayarı (bir etkinlik için yükseltilmiş ödül) sessizce ezilirdi.
    // ⇒ KURAL: **yalnız GENİŞLETİR, asla DARALTMAZ.** Mevcut kademe sayısı
    // tohumdakinden azsa güncellenir; eşit ya da fazlaysa DOKUNULMAZ.
    // Bir operatörün eklediği kademe, bir seed koşumuyla kaybolamaz.
    if (existing) {
      const mevcutKademe = await prisma.leaderboardRewardTier.count({
        where: { configId: existing.id },
      });
      if (mevcutKademe >= cfg.tiers.length) continue;

      await prisma.$transaction(async tx => {
        await tx.leaderboardRewardTier.deleteMany({ where: { configId: existing.id } });
        await tx.leaderboardRewardTier.createMany({
          data: cfg.tiers.map(t => ({
            configId: existing.id,
            minRank: t.minRank,
            maxRank: t.maxRank,
            rewards: t.rewards as Prisma.InputJsonArray,
          })),
        });
      });
      console.log(
        `  ↑ ödül kademesi genişletildi: ${cfg.leaderboardId}/${cfg.periodType} ` +
        `${mevcutKademe} → ${cfg.tiers.length}`,
      );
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
              rewards: t.rewards as Prisma.InputJsonArray,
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
        // 🔴 'ATTACK' → 'LONG' (2026-08-21). Bu satır `BULLISH`/`UPTREND` bir
        // sinyalde "doğru cevap" olarak ATTACK yazıyordu — ve ATTACK
        // matematiksel olarak SHORT'tur (`sanitize-side.ts`). Yani oyun,
        // piyasa YÜKSELİRKEN düşüşten kazanan pozisyonu doğru cevap diye
        // öğretiyordu (`Doctrine/LONG_SHORT_INVERSION.md` bulgu F).
        // ⚠ PROD'DAKİ SATIR BU DEĞİŞİKLİKLE GÜNCELLENMEZ (seed create-only):
        // orası bir İÇERİK kararıdır ve ayrıca raporlanır.
        truePositionLabel: 'LONG',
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
      quoteAsset: 'P1X' as const,
      quoteItemSeedId: null,
      minQuantity: 1,
      pricePrecision: 2,
    },
    {
      id: 'tradepair-item1-usd',
      baseItemSeedId: 'item-1',
      quoteAsset: 'P1X' as const,
      quoteItemSeedId: null,
      minQuantity: 1,
      pricePrecision: 2,
    },
  ];

  for (const pair of pairs) {
    const baseItemId = mappedId(itemIdMap, pair.baseItemSeedId);
    const quoteItemId = pair.quoteItemSeedId ? mappedId(itemIdMap, pair.quoteItemSeedId) : null;

    const baseItemExists = await prisma.item.findUnique({ where: { id: baseItemId } });
    if (!baseItemExists) continue;

    const existingById = await prisma.techNetwork.findUnique({ where: { id: pair.id } });
    if (existingById) continue;

    const existingByComposite = await prisma.techNetwork.findFirst({
      where: {
        baseItemId,
        quoteAsset: pair.quoteAsset,
        quoteItemId,
      },
    });
    if (existingByComposite) continue;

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
      status: 'ACTIVE' as const,
    },
    {
      id: 'caravan-seed-2',
      storeProductSeedId: 'store-product-005',
      itemSeedId: 'item-5',
      startsAt: '2026-01-01T00:00:00.000Z',
      endsAt: '2026-12-31T23:59:59.000Z',
      status: 'ACTIVE' as const,
    },
  ];

  for (const caravanItem of caravanItems) {
    const storeProductId = mappedId(storeProductIdMap, caravanItem.storeProductSeedId);
    const itemId = mappedId(itemIdMap, caravanItem.itemSeedId);
    const startsAt = new Date(caravanItem.startsAt);
    const endsAt = new Date(caravanItem.endsAt);

    const storeProductExists = await prisma.storeProduct.findUnique({ where: { id: storeProductId } });
    const itemExists = await prisma.item.findUnique({ where: { id: itemId } });
    if (!storeProductExists || !itemExists) continue;

    const existingById = await prisma.caravanItem.findUnique({ where: { id: caravanItem.id } });
    if (existingById) continue;

    const existingByComposite = await prisma.caravanItem.findFirst({
      where: {
        itemId,
        startsAt,
        endsAt,
      },
    });
    if (existingByComposite) continue;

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

// 🔴 DIŞA AKTARILDI (2026-08-22) — YETKİ SIZINTISI TESTİ İÇİN.
// Bu fonksiyonun ürettiği satır bir kez SUPER_ADMIN rolüyle doğmuş ve prod'da
// öyle kalmıştı; kusuru yakalayan tek şey VERİYE karşı ölçümdü. Kod-only bir
// test onu göremez, veri testi de zemini kurmadan koşamaz. Emsal:
// `processBulkClose` aynı gerekçeyle export edilmişti (deterministik yarış
// testi). Export test edilebilirlik içindir; üretim yolu değişmedi.
export async function seedSubscriptionPlans() {
  // LFA launch: 4 tier subscription + 1 VIP lifetime. Her tier, ASC'deki
  // karşı productId'ye bağlı storeProduct'a link'lenir. purchaseSubscription
  // servisi storeProduct → subscriptionPlan relation'ı üzerinden plan'ı bulur.
  // Link eksikse 400 "Store product has no subscription plan" atar → Apple
  // para alır, backend reddeder = gerçek revenue leak. Bu yüzden storeProductId
  // set edilmeden plan create edilmiyor.
  const plans = SUBSCRIPTION_PLAN_SEEDS;

  for (const plan of plans) {
    const roleToAssignId = mappedId(roleIdMap, plan.roleSeedId);
    const roleExists = await prisma.role.findUnique({ where: { id: roleToAssignId } });
    if (!roleExists) continue;

    // Linked storeProduct zorunlu (VIP lifetime hariç) — aksi halde purchase akışı kırılır.
    let storeProductId: string | null = null;
    if (plan.storeProductSeedId) {
      const mappedStoreProductId = storeProductIdMap.get(plan.storeProductSeedId);
      if (!mappedStoreProductId) {
        // StoreProduct seed'i çalışmamış; sessiz skip etmek revenue leak yaratır.
        console.warn(
          `[seed] subscriptionPlan ${plan.id} skipped: storeProduct ${plan.storeProductSeedId} not found. ` +
            `Run seedStoreProducts first.`,
        );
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
      // 🔴 GÜVENLİK-KRİTİK ALANLAR KOŞULSUZ HİZALANIR (2026-08-22).
      //
      // Yukarıdaki yama YALNIZ `storeProductId`e bakıyordu ve `continue`
      // ediyordu; `roleToAssignId` ile `tierLevel` bir kez yanlış yazıldıysa
      // seed onları BİR DAHA ASLA onarmıyordu. VIP Lifetime'da `storeProductId`
      // null olduğu için o yama da hiç çalışmıyor — yani satır sonsuza kadar
      // sapmış kalıyordu.
      //
      // PROD ÖLÇÜMÜ (2026-08-22, salt-okur) sapmayı gösterdi:
      //   "VIP Lifetime" → rol **SUPER_ADMIN** · tierLevel **2**
      // oysa seed'in kendi satırı `role-user` + `tierLevel: 99` diyor VE
      // hemen üstündeki yorum tam bu riski yazıyor:
      //   "subscription planı ASLA SUPER_ADMIN atamamalı — satın alma/grant
      //    ile yetki yükseltme riski".
      // Karar koda yazılmış ama VERİYE hiç ulaşmamıştı. Bugün kimse o planı
      // taşımıyor (0 abonelik) — ama Reader §11'de "VIP Lifetime KAZANILIR"
      // dedi; o kapı açıldığı an ödülü kazanan oyuncuya **admin yetkisi**
      // geçerdi. Kusur, tam açılmak üzereyken yakalandı.
      const sapma: Record<string, unknown> = {};
      if (existingById.roleToAssignId !== roleToAssignId) sapma.roleToAssignId = roleToAssignId;
      if (existingById.tierLevel !== plan.tierLevel) sapma.tierLevel = plan.tierLevel;
      if (Object.keys(sapma).length) {
        console.warn(
          `[seed] subscriptionPlan "${plan.name}" SAPMASI onarılıyor:`,
          JSON.stringify({ once: { roleToAssignId: existingById.roleToAssignId, tierLevel: existingById.tierLevel }, sonra: sapma }),
        );
        await prisma.subscriptionPlan.update({ where: { id: plan.id }, data: sapma });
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
      // İKİZ DAL — aynı sapma buradan da geçebilir ([[feedback-ikiz-ekran]]:
      // tek yerde kapatılan kusur ikizinde yaşar). Prod'daki VIP Lifetime
      // satırı bu dala düşüyor olabilir (id sapmışsa isimle bulunur).
      const sapmaN: Record<string, unknown> = {};
      if (existingByName.roleToAssignId !== roleToAssignId) sapmaN.roleToAssignId = roleToAssignId;
      if (existingByName.tierLevel !== plan.tierLevel) sapmaN.tierLevel = plan.tierLevel;
      if (Object.keys(sapmaN).length) {
        console.warn(
          `[seed] subscriptionPlan "${plan.name}" SAPMASI (isim dalı) onarılıyor:`,
          JSON.stringify({ once: { roleToAssignId: existingByName.roleToAssignId, tierLevel: existingByName.tierLevel }, sonra: sapmaN }),
        );
        await prisma.subscriptionPlan.update({ where: { id: existingByName.id }, data: sapmaN });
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
    type: 'NEW_USER_DAILY' as const,
    isActive: true,
    durationDays: 7,
    totalPotentialRewardUsd: 70,
    // 🔴 OYUNCU METNİ — eski hâl 'for development environment' diyordu ve
    //   CANLIDA oyuncunun ekranındaydı (karne/probe/rewards.png,
    //   2026-09-12). İç not, oyuncuya gösterilen bir cümle olamaz.
    //   2026-10-02: P1X adı oyuncuya görünmez (h.34) — metin
    //   `src/content/odul-kampanya` kaynağından, sayısı bu tohumdan kurulur.
    description: kampanyaAciklamasi('reward-campaign-new-user-daily', 'en', { gunlukP1x: 10, gun: 7 }),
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
    } else {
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

  // 🔴 BAYAT AÇIKLAMA ONARILIR — tohum yalnız YOKSA yaratıyordu, VARSA hiç
  //   dokunmuyordu. Sonuç: 'for development environment' cümlesi canlıda
  //   oyuncunun ekranında kaldı. Tohumun işi yalnız DOĞURMAK değil, yazdığı
  //   şeyin DOĞRU KALMASINI sağlamaktır; yoksa bir kez yanlış yazılan metin
  //   sonsuza kadar yanlış kalır.
  //   ⚠ Yalnız AÇIKLAMA hizalanır — süre/ödül/aktiflik gibi ekonomik alanlar
  //     LiveOps kararıdır ve tohum onları EZMEZ.
  await prisma.rewardCampaign.update({
    where: { id: campaignId },
    data: { description: campaignSeed.description },
  });

  /**
   * 🔴 KAMPANYA 7 GÜN İLAN EDİYORDU, 3 GÖREV TANIMLIYDU (2026-08-25).
   *
   * `durationDays: 7` · `totalPotentialRewardUsd: 70` — ama gün 4·5·6·7 için
   * TANIM YOKTU. Sunucu o günlerde `reward.process.no_task_defined` logluyor
   * ve oyuncu hiçbir şey alamıyordu: **70 vaat, 30 teslim edilebilir.**
   * (Authenticity yasa-4: gösterilen ama verilmeyen vaat.)
   *
   * KARAR (§4.10.A · ekonomi ⇒ ÖLÇÜM, Reader'a sorulmaz): **süre KISILMADI,
   * GÖREV EKLENDİ.** Gerekçe: `NEW_USER_DAILY` bir TUTMA mekanizmasıdır;
   * süreyi 3'e indirmek vaadi dürüstleştirir ama oyuncuyu **dört gün erken
   * bırakır**. Ve dört gün için yeni bir görev TİPİ gerekmiyor — mevcut üç
   * tip, artan zorlukla yeterli.
   *
   * ⚠ PARAMETRE ADLARI DÜZELTİLDİ. Eski hâl seed ile handler'ı ayrıştırıyordu:
   * `minOrders` yazılıyordu, `handleCreateOrderStrategy` `minOrderCount`
   * okuyordu ⇒ eşik **hep 1**di. `minLogins`/`minSignals` ise hiçbir
   * handler tarafından okunmuyordu (ölü alan). Artık alanlar
   * `RewardTaskParams` tipinde tanımlı ve uyuşmazlık DERLEME zamanında çıkar.
   */
  const dailyTasks: Array<{
    id: string;
    dayIndex: number;
    taskType: 'LOGIN_ONCE' | 'CREATE_ORDER_AT_LEAST_N' | 'APPLY_SIGNAL_ONCE';
    rewardUsd: number;
    taskParams: RewardTaskParams;
  }> = [
    // ── İLK ÜÇ GÜN: giriş → ilk emir → ilk sinyal (değişmedi, params düzeldi)
    { id: 'reward-task-day-1', dayIndex: 1, taskType: 'LOGIN_ONCE', rewardUsd: 10, taskParams: {} },
    { id: 'reward-task-day-2', dayIndex: 2, taskType: 'CREATE_ORDER_AT_LEAST_N', rewardUsd: 10, taskParams: { minOrderCount: 1 } },
    { id: 'reward-task-day-3', dayIndex: 3, taskType: 'APPLY_SIGNAL_ONCE', rewardUsd: 10, taskParams: {} },

    // ── GÜN 4-7: ARTAN ZORLUK, yeni tip YOK.
    // Gün 4 bilerek EN DÜŞÜK sürtünme (yalnız dönmek): 4. gün, yeni oyuncunun
    // en çok düştüğü yerdir ve orada bir duvar koymak kampanyanın kendi
    // amacını (tutma) yer.
    { id: 'reward-task-day-4', dayIndex: 4, taskType: 'LOGIN_ONCE', rewardUsd: 10, taskParams: {} },
    { id: 'reward-task-day-5', dayIndex: 5, taskType: 'CREATE_ORDER_AT_LEAST_N', rewardUsd: 10, taskParams: { minOrderCount: 2 } },
    { id: 'reward-task-day-6', dayIndex: 6, taskType: 'APPLY_SIGNAL_ONCE', rewardUsd: 10, taskParams: {} },
    { id: 'reward-task-day-7', dayIndex: 7, taskType: 'CREATE_ORDER_AT_LEAST_N', rewardUsd: 10, taskParams: { minOrderCount: 3 } },
  ];
  // 7 gün × 10 = 70 ⇒ `totalPotentialRewardUsd` ile TAM hizalı.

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
    { platform: 'IOS' as const, minVersion: '1.0.0', currentVersion: '1.0.0' },
    { platform: 'ANDROID' as const, minVersion: '1.0.0', currentVersion: '1.0.0' },
    { platform: 'WEB' as const, minVersion: '1.0.0', currentVersion: '1.0.0' },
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

async function ensureMemoryCorePoolState(memoryCoreId: string) {
  const defaultDistributions: Record<MemoryCorePool, number> = {
    MAIN: 100,
    ACTIVITY: 0,
    TERMINAL: 0,
    MARKET: 0,
  };

  for (const pool of Object.values(MemoryCorePool)) {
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
  const memoryCores = readSeed<
    Array<{
      id: string;
      userId: string;
      p1xBalance?: string | number;
      p1xReserved?: string | number;
      mode?: 'CROSS' | 'ISOLATED';
      distributionType?: 'MANUAL' | 'AUTOMATIC';
    }>[number]
  >('memoryCore.seed.json');

  for (const memoryCore of memoryCores) {
    const userId = mappedId(userIdMap, memoryCore.userId);
    const userExists = await prisma.user.findUnique({ where: { id: userId } });
    if (!userExists) continue;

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

export async function startSeed() {
  await seedRoles();
  await seedPermissions();
  await seedRolePermissions();
  await seedConfigurations();

  await seedRefinementConfig();
  console.log('[OK] 19. Refinement config added / verified');

  // THE ROAD basamak tanımları (F04 §5.1) — karanlık doğar, `active`a dokunmaz.
  await seedStreakMilestones(sharedPrisma);
  console.log('[OK] 19b. Streak milestone defs (THE ROAD) added / verified');

  await seedLeaderboardRewards();
  console.log('[OK] 20. Leaderboard Reward configs verified');

  await seedUsers();
  await seedUserRoles();
  await seedUserNotificationPreferences();

  await seedGames();
  await seedCategories();
  await seedItems();
  // S-07 — içerik çevirileri item/game seed'lerinden SONRA (id'ler
  // itemCode/gameCode'dan çözülür; yeni ortam TR içerikle doğar).
  await seedContentTranslations();
  await seedMasterItems();
  await seedTradePairs();
  // KARAR 25 (G3) — beş coin eşyası + P1X ağı; küme coin-kapsami'den, liste yok.
  await seedCoinEsyalari(prisma);

  await seedStoreProducts();
  // Paket katalogu — `storeProduct`tan SONRA (fiyat/durum bağlamı orada
  // kurulur) ve `topUp`tan ÖNCE. Create-only; gerekçe fonksiyon başlığında.
  await seedPackDefinitions();
  await seedTopUps();
  await seedCaravanItems();
  await seedSubscriptionPlans();
  await seedUserItems();
  await seedStoreItems();
  await seedUserItemReservations();

  await seedMemoryCores();
  await seedSignals();
  await seedNotificationTemplates(prisma);
  await seedRewardCampaigns();
  await seedAppInfo();
}

/**
 * YALNIZ OYUNUN STATİK VERİSİ (2.0 · 2026-09-23) — `start.ts static`.
 *
 * "Her şey gerçek" kuralı (plan §0.3): sahte oyuncu, uydurma sayı yazılmaz.
 * `startSeed()`in şu adımları BİLEREK DIŞARIDA:
 *   · seedUsers / seedUserRoles / seedUserNotificationPreferences — 12 test
 *     hesabı (`user1@…`, `getuser@…`); oyuncu değiller.
 *   · seedUserItems / seedStoreItems / seedUserItemReservations — o hesapların
 *     envanteri ve pazar ilanları (placehold.co görselli satıcılar).
 *   · seedMemoryCores — o hesapların P1X bakiyeleri.
 *   · seedSignals — "Development signal snapshot for integration tests":
 *     uydurma trend/olasılık değerleri taşıyan bir sinyal.
 *   · seedCaravanItems — Basic abonelik ürününe Demolition Ram bağlayan
 *     geliştirme eşlemesi; kervan rafının gerçek üreticisi
 *     `scripts/seed-caravan-rafi.ts`.
 *   · seedAppInfo — 1.0.0 literalleri; 2.0 satırı ayrı ve bilinçli yazılır.
 */
export async function startStaticSeed() {
  await seedRoles();
  await seedPermissions();
  await seedRolePermissions();
  await seedConfigurations();
  await seedRefinementConfig();
  await seedStreakMilestones(sharedPrisma);
  await seedLeaderboardRewards();

  await seedGames();
  await seedCategories();
  await seedItems();
  await seedContentTranslations();
  await seedMasterItems();
  await seedTradePairs();
  await seedCoinEsyalari(prisma);

  await seedStoreProducts();
  await seedPackDefinitions();
  await seedTopUps();
  await seedSubscriptionPlans();

  await seedNotificationTemplates(prisma);
  await seedRewardCampaigns();
}

async function main() {
  const args = process.argv.slice(2);
  
  if (args.length > 0) {
    const seedType = args[0];
    console.log(`[SEED] Running specific seed: ${seedType}`);

    switch (seedType) {
      case 'notifications':
      case 'notification-templates':
        await seedNotificationTemplates(prisma);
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
        await seedRefinementConfig();
        console.log('[OK] Refinement config seeded.');
        break;
      case 'static':
        await startStaticSeed();
        console.log('[OK] Static game data seeded (no test users, no fixtures).');
        break;
      // Add more specific seeds here as needed
      default:
        console.log(`[ERROR] Unknown seed type: ${seedType}`);
        console.log('Available specific seeds: notifications, leaderboard, campaigns, refinement, static');
        process.exit(1);
    }
  } else {
    // Run all seeds if no specific argument is provided
    await startSeed();
  }
}
// T0-7 — bu dosya artık HEM script HEM modüldür: grant-katalog testi
// (tests/seed/grant-catalog.test.ts) kanonik seed fonksiyonlarını import
// eder. Guard olmadan import ANINDA tüm seed'i çalıştırırdı.
if (require.main === module) {
main()
  .catch((error) => {
    console.error('Seed islemi sirasinda hata olustu:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
}

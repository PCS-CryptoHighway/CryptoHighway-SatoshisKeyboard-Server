import { DOKTRIN_RELIK_ONEKLERI } from "./relik-onekleri";
import prisma from "../../core/config/db";
import logger from "../../core/config/logger";
import { kazanimIziniYukselt } from "../user/item/kazanim.db";
import { paraBirimiMi } from "../sk-cekirdek/para.rules";

/**
 * Tier → Internal Level mapping for item grants.
 * Primal +0 = 11010, Ancient +0 = 1010, Paragon +0 = 10, Normal +0 = 0
 */
const TIER_LEVEL_MAP: Record<string, number> = {
    Primal: 11010,
    Ancient: 1010,
    Paragon: 10,
    Normal: 0,
    Basic: 0,
};

/** Basic tier consumable item codes (Gold & Scrolls) */
const BASIC_CONSUMABLE_CODES = ['GOLD', 'REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL'];

/**
 * DOKTRİN RELİKLERİ LFA DROP HAVUZUNDA DEĞİLDİR — R2 "çıkar" (T23 · 2026-09-11 · READER_RUNBOOK 0j).
 *
 * Ölçüm (prod, 2026-09-10): havuzdaki 39 eşyanın 15'i doktrin reliğiydi (%38). Kimlik nesnesi
 * drop olarak düşüyor ve düştüğü an Gold'a satılabiliyordu — "yaldız oyunda kazanılır, asla
 * satın alınmaz" cümlesi yalan kalıyordu. Relik KAZANILIR (etkinlik/rütbe), rastgele düşmez.
 *
 * ⚠ LFA MEKANİĞİNE SIFIR TEMAS: tier/oran/level/quantum değişmedi; yalnız havuzun ÜYELİĞİ.
 * ⚠ SAHİPLİK KORUNUR: bu süzgeç bir sorgu koşuludur; sahip olunan hiçbir eşyaya dokunmaz.
 * Önekler Order sözlüğüyle birebir (BUSHIDO · TEMPEST · TETSU — bkz. OrderSalute.order).
 */
export { DOKTRIN_RELIK_ONEKLERI } from "./relik-onekleri";

/** Relik dışlama yüklemi — önek listesi saf modülde (`relik-onekleri.ts`), harita da oradan okur. */
const RELIK_DISLAMA = DOKTRIN_RELIK_ONEKLERI.map(onek => ({ itemCode: { startsWith: onek } }));

/**
 * Kademeli (Primal/Ancient/Paragon/Normal) LFA drop havuzu — TEK KAYNAK (seçici + test + canlı sayım).
 * Yüklem DONUK: envanter haritası aynı imzayı `LFA_DROP_HAVUZ_FILTRE_IMZASI` olarak taşır
 * (envanter-kanal nöbeti YASA-6) — buradaki `where` değişirse harita da birlikte taşınır.
 * ⚠ Sıralama ödülü işçisinin havuzu (`lfa-leaderboard-reward.worker.ts`) relik DIŞLAMAZ:
 *   relik KAZANILIR (rank) ama düşmez — iki havuz bilerek farklıdır.
 */
export async function kademeliDropHavuzu() {
    return prisma.item.findMany({
        where: { status: 'ACTIVE', consumable: false, itemCode: { notIn: BASIC_CONSUMABLE_CODES }, NOT: RELIK_DISLAMA },
    });
}

/**
 * Drop awarded → ensure a TradePair (TechNetwork) exists with GOLD as quote.
 * The terminal's "Owned" filter joins userItems × tradePairs by baseItemId;
 * without this pair, drops never appear in the sell list. Pattern matches
 * the on-demand lazy creation in store.item.service.ts (single source of
 * shape), but pulled forward to drop time so the user can sell immediately
 * without first attempting a list-for-sale flow.
 *
 * GOLD itself is the quote currency — never paired against itself.
 * Idempotent via the @@unique([baseItemId, quoteAsset, quoteItemId])
 * constraint on TechNetwork; concurrent drops of the same item resolve
 * cleanly through Prisma's upsert.
 */
async function ensureTradePairForItem(itemId: string, itemCode: string): Promise<void> {
    if (paraBirimiMi(itemCode)) return; // para birimi (GOLD · H2O) kendine karşı çift açmaz

    const goldItem = await prisma.item.findFirst({ where: { itemCode: 'GOLD' } });
    if (!goldItem) {
        logger.warn(`ensureTradePairForItem: GOLD item missing from DB — pair not created for ${itemCode} (${itemId})`);
        return;
    }

    await prisma.techNetwork.upsert({
        where: {
            baseItemId_quoteAsset_quoteItemId: {
                baseItemId: itemId,
                quoteAsset: 'ITEM',
                quoteItemId: goldItem.id,
            },
        },
        update: {},
        create: {
            baseItemId: itemId,
            quoteAsset: 'ITEM',
            quoteItemId: goldItem.id,
            status: 'ACTIVE',
            minQuantity: 1,
            pricePrecision: 2,
        },
    });
}

export interface DropResult {
    itemName: string;
    itemCode: string;
    imageUrl: string;
    level: number;
    tierDisplay: string;
}

/**
 * Resolves a drop tier into an actual item and grants it to the user.
 * - Primal/Ancient/Paragon/Normal: Random item from ALL game items (non-consumable), at tier level.
 * - Basic: Random consumable from Gold/Boost Scroll/Copy Scroll, quantity 1, level 0.
 * 
 * @param userId The user who earned the drop
 * @param dropTier The tier rolled by the Waterfall RNG
 * @returns The resolved drop result with item details, or null if resolution fails
 */
export async function resolveDrop(userId: string, dropTier: string): Promise<DropResult | null> {
    try {
        if (dropTier === "None") return null;

        const level = TIER_LEVEL_MAP[dropTier] ?? 0;

        if (dropTier === "Basic") {
            return await resolveBasicDrop(userId);
        }

        return await resolveTieredDrop(userId, dropTier, level);
    } catch (err) {
        logger.error(`Failed to resolve drop for ${userId} (tier: ${dropTier})`, err);
        return null;
    }
}

/**
 * Basic drop: Random consumable from Gold, Boost Scroll, Copy Scroll.
 * Grants quantity 1 at level 0.
 */
async function resolveBasicDrop(userId: string): Promise<DropResult | null> {
    const items = await prisma.item.findMany({
        where: { itemCode: { in: BASIC_CONSUMABLE_CODES }, status: 'ACTIVE' },
    });

    if (items.length === 0) {
        logger.warn(`No basic consumable items found in DB for drop resolution`);
        return null;
    }

    const chosen = items[Math.floor(Math.random() * items.length)];

    // Grant to user — KAZANIM İZİ: bu bir DROP'tur, oyuncu oynayarak aldı.
    // `origin: 'EARNED'` AÇIKÇA yazılır (şema varsayılanına GÜVENİLMEZ:
    // varsayılan bir karar değil bir kazadır).
    const dusen = await prisma.userItem.upsert({
        where: { user_item_unique_user_item: { userId, itemId: chosen.id, level: 0 } },
        update: { quantity: { increment: 1 } },
        create: {
            userId, itemId: chosen.id, level: 0, quantity: 1,
            origin: 'EARNED', acquisition: 'EARNED_DROP',
        },
    });
    // Mevcut satır satın alınmış olabilir — iz YUKARI çıkar, aşağı inmez.
    await kazanimIziniYukselt(prisma, dusen.id, 'EARNED_DROP', 'LFA düşüşü');

    await ensureTradePairForItem(chosen.id, chosen.itemCode);

    logger.info(`🎁 Basic Drop: ${chosen.name} granted to ${userId}`);

    return {
        itemName: chosen.name,
        itemCode: chosen.itemCode,
        imageUrl: chosen.imageUrl,
        level: 0,
        tierDisplay: "Basic",
    };
}

/**
 * Tiered drop (Primal/Ancient/Paragon/Normal):
 * Random non-consumable item from ALL game items, granted at the tier's base level.
 */
async function resolveTieredDrop(userId: string, dropTier: string, level: number): Promise<DropResult | null> {
    // Havuz TEK KAYNAKTAN: ACTIVE + non-consumable, temel tüketilebilirler ve doktrin relikleri HARİÇ.
    const items = await kademeliDropHavuzu();

    if (items.length === 0) {
        logger.warn(`No items found for tiered drop resolution (tier: ${dropTier})`);
        return null;
    }

    const chosen = items[Math.floor(Math.random() * items.length)];

    // Grant to user at the tier's base level — KAZANIM İZİ: DROP.
    const dusen = await prisma.userItem.upsert({
        where: { user_item_unique_user_item: { userId, itemId: chosen.id, level } },
        update: { quantity: { increment: 1 } },
        create: {
            userId, itemId: chosen.id, level, quantity: 1,
            origin: 'EARNED', acquisition: 'EARNED_DROP',
        },
    });
    await kazanimIziniYukselt(prisma, dusen.id, 'EARNED_DROP', `LFA düşüşü · ${dropTier}`);

    await ensureTradePairForItem(chosen.id, chosen.itemCode);

    // Build tier display string
    const tierDisplayMap: Record<string, string> = {
        Primal: `Primal +0`,
        Ancient: `Ancient +0`,
        Paragon: `Paragon +0`,
        Normal: `+0`,
    };

    logger.info(`🎁 ${dropTier} Drop: ${chosen.name} (${tierDisplayMap[dropTier]}) granted to ${userId}`);

    return {
        itemName: chosen.name,
        itemCode: chosen.itemCode,
        imageUrl: chosen.imageUrl,
        level,
        tierDisplay: tierDisplayMap[dropTier] ?? `+${level}`,
    };
}

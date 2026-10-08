import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { calculateItemStats, ITEM_BLUEPRINTS } from '../items/item.blueprint';
import logger from '../../core/config/logger';
import { invalidateEquippedEffectsCache } from '../lfa/lfa.service';
import {
  PasifDurumu,
  pasifUykuDurumunuIsle,
  sahipOlunanEnYuksekSeviye,
  sahipOlunanKodlar,
} from './pasif.sahiplik';

// ============================================================
// SLOT → MODULE MAPPING
// ============================================================

export const SLOT_GAME_MAP: Record<number, string> = {
  1: 'lfa',
  2: 'prompt',
  3: 'crypto',
};

/** gameSlug → slot ters eşleşme */
const GAME_SLOT_MAP: Record<string, number> = Object.fromEntries(
  Object.entries(SLOT_GAME_MAP).map(([k, v]) => [v, Number(k)]),
);

const BADGE_BASE_PARAGON = 1000;
/**
 * Set'in CANLI kuralı: o modülde TAKILI eşya SAYISI (hangi eşya olduğu
 * sorulmaz). `lfa/badge/badge.blueprint.ts` içindeki `BADGE_SETS` üçlüsü
 * (FIRE_MASTER + APS_MASTER + OMEGATSU_MASTER) çalışma zamanında HİÇBİR
 * yerden okunmaz (2026-09-11 ölçümü: src/ · tests/ · scripts/ ağacında
 * `BADGE_SETS` sıfır isabet, tek anma early-user-reward.service.ts:81'deki
 * yorumdur). Yani kilidin iki defteri var ve oyuncuya gösterilecek olan
 * BUDUR. `export` — kilidi ekranda yazan taraf sayıyı KOPYALAMASIN diye:
 * kopyalanan eşik, iki defterin sessizce ayrıştığı yerdir.
 */
export const REQUIRED_ITEMS = 3;

// ============================================================
// FRAME LEVEL (LoL-tarzı çerçeve evrimleşmesi)
// ============================================================

const getFrameLevel = (paragon: number): number => {
  if (paragon >= 4000) return 5; // Efsanevi
  if (paragon >= 3000) return 4; // Epik
  if (paragon >= 2000) return 3; // Nadir
  if (paragon >= 1100) return 2; // Gelişmiş
  if (paragon >= 1000) return 1; // Temel
  return 0;
};

// ============================================================
// TYPES
// ============================================================

export interface BadgeSlotView {
  slot: number;
  gameSlug: string;
  setComplete: boolean;
  paragon: number;
  frameLevel: number;
  equippedItems: EquippedBadgeItem[];
  /** KARAR 67: yalnız oyuncunun SAHİP OLDUĞU (quantity > 0) havuz eşyaları. */
  availablePassives: string[];
  selectedPassive: string | null;
  /** Pasifin statı — `passiveLevel` ile hesaplanır; DORMANT'ta `null`. */
  passives: Record<string, number> | null;
  /**
   * KARAR 67 (2026-10-07): pasifin ÇALIŞTIĞI seviye = sahip olunan en yüksek
   * kopyanın seviyesi (paragon DEĞİL). Kopya yoksa `null` + `DORMANT`:
   * seçim durur, etki 0, kopya edinilince kendiliğinden ACTIVE. Pasif
   * seçili değilse ikisi de `null`.
   */
  passiveLevel: number | null;
  passiveState: PasifDurumu | null;
}

interface EquippedBadgeItem {
  itemCode: string;
  level: number;
  name: string;
  imageUrl: string | null;
}

// ============================================================
// GET BADGE SLOT
// ============================================================

/**
 * Bir slot'taki badge durumunu hesaplar.
 * Equipped item'lardan paragon hesaplar, selectedPassive ile pasif stat döndürür.
 * Item'lar SİLİNMEZ — equip/unequip ile badge otomatik aktif/deaktif olur.
 */
export const getBadgeSlot = async (userId: string, slot: number): Promise<BadgeSlotView> => {
  const gameSlug = SLOT_GAME_MAP[slot];
  if (!gameSlug) throw new HttpError(400, 'invalid_slot');

  // O modüle ait equipped item'ları çek
  const equipped = await prisma.userItemEquipment.findMany({
    where: { userId, gameSlug },
    include: {
      userItem: {
        include: { item: { select: { itemCode: true, name: true, imageUrl: true } } },
      },
    },
  });

  const equippedItems: EquippedBadgeItem[] = equipped.map(e => ({
    itemCode: e.userItem.item.itemCode,
    level: e.userItem.level ?? 0,
    name: e.userItem.item.name,
    imageUrl: e.userItem.item.imageUrl ?? null,
  }));

  const setComplete = equippedItems.length >= REQUIRED_ITEMS;

  // Paragon = 1000 + toplam level
  const totalLevel = equippedItems.reduce((sum, i) => sum + i.level, 0);
  const paragon = setComplete ? BADGE_BASE_PARAGON + totalLevel : 0;
  const frameLevel = setComplete ? getFrameLevel(paragon) : 0;

  // Pasif havuzu — KARAR 67: modülün BÜTÜN eşyaları değil, oyuncunun
  // ENVANTERİNDE `quantity > 0` kopyası olan havuz eşyaları (kuşanılı hariç).
  // Tek doğruluk kaynağı envanterdir (`pasif.sahiplik.ts`).
  const sahipOlunan = await sahipOlunanKodlar(userId, gameSlug);
  const equippedCodes = new Set(equippedItems.map(i => i.itemCode));
  const availablePassives = [...sahipOlunan]
    .filter(code => code in ITEM_BLUEPRINTS && !equippedCodes.has(code))
    .sort();

  // selectedPassive ve passives
  let selectedPassive: string | null = null;
  let passives: Record<string, number> | null = null;
  let passiveLevel: number | null = null;
  let passiveState: PasifDurumu | null = null;

  if (setComplete) {
    const badge = await prisma.userBadge.findUnique({
      where: { userId_slot: { userId, slot } },
    });

    selectedPassive = badge?.selectedPassive ?? null;

    if (selectedPassive) {
      // KARAR 67: stat, sahip olunan en yüksek kopyanın SEVİYESİYLE hesaplanır
      // (eskiden `paragon` idi → Omegatsu ×1000, Ultimate %1060). Kopya yoksa
      // pasif UYUR: seçim silinmez, stat yok.
      passiveLevel = await sahipOlunanEnYuksekSeviye(userId, selectedPassive);
      passiveState = passiveLevel === null ? 'DORMANT' : 'ACTIVE';
      passives = passiveLevel === null ? null : calculateItemStats(selectedPassive, passiveLevel);
      // Uyuyorsa BİR KEZ zil bildirimi; uyanınca işaret silinir. Hata
      // yutulur ve loglanır — rozet okuması düşmez (`pasif.sahiplik.ts`).
      await pasifUykuDurumunuIsle(userId, slot, selectedPassive, passiveLevel);
    }
  }

  return {
    slot,
    gameSlug,
    setComplete,
    paragon,
    frameLevel,
    equippedItems,
    availablePassives,
    selectedPassive,
    passives,
    passiveLevel,
    passiveState,
  };
};

// ============================================================
// GET ALL BADGE SLOTS
// ============================================================

export const getAllBadgeSlots = async (userId: string): Promise<BadgeSlotView[]> => {
  const slots = Object.keys(SLOT_GAME_MAP).map(Number);
  return Promise.all(slots.map(slot => getBadgeSlot(userId, slot)));
};

// ============================================================
// SELECT BADGE PASSIVE
// ============================================================

/**
 * Kullanıcı bir slot için hangi pasifi aktif edeceğini seçer.
 * Seçilen itemCode, o MODÜLÜN ITEM HAVUZUNDA olmalı (sadece equipped 3'ten değil)
 * VE — KARAR 67 (2026-10-07) — oyuncunun ENVANTERİNDE `quantity > 0` kopyası
 * olmalı: pasif, sahip olunmayan eşyadan seçilemez (`passive_not_owned`).
 * Eski doküman "tüm LFA eşyaları arasından" diyordu; canlı kural sahipliktir.
 */
export const selectBadgePassive = async (
  userId: string,
  slot: number,
  itemCode: string,
): Promise<BadgeSlotView> => {
  const gameSlug = SLOT_GAME_MAP[slot];
  if (!gameSlug) throw new HttpError(400, 'invalid_slot');

  // 3 item equipped mi?
  const equipped = await prisma.userItemEquipment.findMany({
    where: { userId, gameSlug },
    include: {
      userItem: {
        include: { item: { select: { itemCode: true } } },
      },
    },
  });

  if (equipped.length < REQUIRED_ITEMS) {
    throw new HttpError(400, 'set_incomplete');
  }

  // Seçilen itemCode bu modülün item havuzunda mı? (tüm modül item'ları)
  const moduleItem = await prisma.item.findFirst({
    where: { itemCode, game: { slug: gameSlug } },
  });
  if (!moduleItem) {
    throw new HttpError(400, 'item_not_in_module_pool');
  }

  // Seçilen itemCode zaten equipped mi? Equipped item rozet pasifi olamaz.
  const equippedCodes = equipped.map(e => e.userItem.item.itemCode);
  if (equippedCodes.includes(itemCode)) {
    throw new HttpError(400, 'Equipped item cannot be selected as badge passive', undefined, 'ITEM_ALREADY_EQUIPPED');
  }

  // itemCode'un blueprint'i var mı?
  if (!(itemCode in ITEM_BLUEPRINTS)) {
    throw new HttpError(400, 'item_has_no_passive_stats');
  }

  // KARAR 67 — SAHİPLİK: envanterde `quantity > 0` kopyası yoksa seçilemez.
  // Sunucu iki yerde sınar: burada (seçim) ve `lfa.service.ts` (etki).
  const sahipSeviye = await sahipOlunanEnYuksekSeviye(userId, itemCode);
  if (sahipSeviye === null) {
    throw new HttpError(400, 'passive_not_owned', undefined, 'PASSIVE_NOT_OWNED');
  }

  // Paragon hesapla
  const totalLevel = equipped.reduce((sum, e) => sum + (e.userItem.level ?? 0), 0);
  const paragon = BADGE_BASE_PARAGON + totalLevel;

  // Upsert badge
  await prisma.userBadge.upsert({
    where: { userId_slot: { userId, slot } },
    create: { userId, slot, paragon, selectedPassive: itemCode },
    update: { paragon, selectedPassive: itemCode },
  });

  logger.info('[Badge] passive selected', { userId, slot, itemCode, paragon });

  // 2026-05-05 — Faz 2.1: badge passive değişimi LFA equipped effects
  // hesabını etkiliyor (lfa.service.ts'te `userBadge.selectedPassive`
  // fallback effect olarak applyItemEffect ile uygulanıyor). Cache temizle.
  if (gameSlug === 'lfa') {
    invalidateEquippedEffectsCache(userId);
  }

  return getBadgeSlot(userId, slot);
};

// ============================================================
// SYNC BADGE ON EQUIP/UNEQUIP
// ============================================================

/**
 * Equip veya unequip olduğunda badge otomatik güncellenir.
 * - 3 item equipped ise: paragon yeniden hesaplanır, UserBadge güncellenir
 * - 3'ten az ise: UserBadge silinir (badge deaktif)
 *
 * Bu fonksiyon equipUserItem ve unequipUserItem sonrası çağrılmalı.
 */
export const syncBadgeOnEquipChange = async (userId: string, gameSlug: string): Promise<void> => {
  const slot = GAME_SLOT_MAP[gameSlug];
  if (slot === undefined) return; // Bu gameSlug'ın badge slot'u yok

  await prisma.$transaction(async (tx) => {
    const equipped = await tx.userItemEquipment.findMany({
      where: { userId, gameSlug },
      include: {
        userItem: { select: { level: true } },
      },
    });

    if (equipped.length >= REQUIRED_ITEMS) {
      // Set complete — paragon güncelle
      const totalLevel = equipped.reduce((sum, e) => sum + (e.userItem.level ?? 0), 0);
      const paragon = BADGE_BASE_PARAGON + totalLevel;

      const existing = await tx.userBadge.findUnique({
        where: { userId_slot: { userId, slot } },
      });

      if (existing) {
        await tx.userBadge.update({
          where: { id: existing.id },
          data: { paragon },
        });
      }
      // Badge yoksa ve henüz pasif seçilmediyse: badge oluşturma — kullanıcı pasif seçince oluşur

      logger.debug('[Badge] synced paragon', { userId, slot, paragon });
    } else {
      // Set incomplete — badge deaktif et
      await tx.userBadge.deleteMany({
        where: { userId, slot },
      });

      logger.debug('[Badge] deactivated (set incomplete)', { userId, slot });
    }
  });

  // 2026-05-05 — Faz 2.1: equip/unequip sonrası bu fonksiyon çağrılır;
  // badge paragon ya da varlığı değişti → LFA effects cache temizle.
  if (gameSlug === 'lfa') {
    invalidateEquippedEffectsCache(userId);
  }
};

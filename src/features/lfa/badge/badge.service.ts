import { getBadgeSlot, REQUIRED_ITEMS } from '../../v3-badge/badge.service';
import logger from '../../../core/config/logger';
import { BadgeStatusView } from './badge.types';
import { esyaAdlari } from '../../items/esya-adi';

const LFA_BADGE_SLOT = 1;

/**
 * LFA badge durumunu V3 badge sisteminden döndürür.
 * Geriye uyumluluk için eski BadgeStatusView formatına çevirir.
 */
export async function getBadgeStatus(userId: string): Promise<BadgeStatusView> {
  const slot = await getBadgeSlot(userId, LFA_BADGE_SLOT);
  // KARAR 105 · Blok 290: rozet adı katalog adından ("Omegatsu Master Badge");
  // eskiden koddan kuruluyordu ("OMEGATSU_MASTER Badge"). Katalogda yoksa kod.
  const pasif = slot.setComplete ? slot.selectedPassive : null;
  // Blok 304: katalog adı ayrıca `passiveName` olarak gider (add-only). Uyku
  // (DORMANT) sahipliği sorar, katalogu değil: uyuyan pasif de adını alır.
  // Katalogda yoksa `null` — sunucu ad uydurmaz (geri düşüş yalnız eski
  // `displayName`de kalır).
  const katalogAdi = pasif ? (await esyaAdlari([pasif])).get(pasif) ?? null : null;
  const pasifAdi = pasif ? katalogAdi ?? pasif : null;

  return {
    setComplete: slot.setComplete,
    // KİLİDİN SAYACI + EŞİĞİ — ikisi de yanıtta yazılı olmak ZORUNDA:
    // istemci kilidi ancak "kaç/kaçtan" bilirse çizebilir, ve eksik anahtar
    // Swift tarafında TÜM yanıtı düşürür (bkz. badge.types.ts yorumu).
    equippedCount: slot.equippedItems.length,
    requiredCount: REQUIRED_ITEMS,
    setItems: slot.equippedItems.map(i => ({
      itemCode: i.itemCode,
      equipped: true,
    })),
    activeBadge: slot.setComplete && slot.selectedPassive ? {
      setId: 'LFA_CORE_SET',
      itemCode: slot.selectedPassive,
      displayName: `${pasifAdi} Badge`,
      description: `Paragon ${slot.paragon} — Frame Level ${slot.frameLevel}`,
      passives: slot.passives ?? {},
      // KARAR 67: pasifin çalıştığı seviye + uyku durumu (ekleme; iOS eski
      // alanları aynen okur).
      passiveLevel: slot.passiveLevel,
      passiveState: slot.passiveState ?? 'DORMANT',
      // KARAR 105 · Blok 304: pasif eşyanın katalog adı (DB `Item.name`).
      passiveName: katalogAdi,
    } : null,
  };
}

/**
 * LFA badge pasif efektlerini döndürür.
 */
export async function getActiveBadgePassives(
  userId: string,
): Promise<Record<string, number> | null> {
  try {
    const slot = await getBadgeSlot(userId, LFA_BADGE_SLOT);
    return slot.passives;
  } catch (error) {
    logger.warn('badge.passives.error', { userId, error });
    return null;
  }
}

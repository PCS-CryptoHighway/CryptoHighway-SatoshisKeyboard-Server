import { PrismaClient } from '@prisma/client';

/**
 * THE ROAD basamak tanımları (F04 §1.3 · §5.1, 2026-09-10).
 *
 * Uydurulmuş tek sayı yok: her basamak üç bağımsız kaynağın kesişimidir —
 * (i) The Reader'ın 2026-05-05 yazılı spec'i (hafta · ay · çeyrek · yıl · 2 yıl ·
 * Rank 1 = 1280 gün), (ii) iOS `StreakTier.forStreak` eşikleri, (iii) diskteki
 * StreakBadgeT1…T6 varlıkları. 1 ile 7 arasında basamak YOKTUR (§1.4); 316/640/1000
 * streak eşiği DEĞİLDİR (§1.5 — signalLevel'e aittir).
 *
 * `active: false` DOĞAR (çifte karanlık: STREAK_MILESTONES_ENABLED bayrağı + satır).
 * Upsert yalnız TANIMI yazar; `active`ı prod'da açmak ayrı bir karardır (upsert `active`ı
 * ellemez — açılmış bir basamağı seed yeniden karartmaz).
 *
 * rewardClass: 7/30/90 = MARK (işaret + kayıt) · 365/730/1280 = SEALED (sınıfı §4.3
 * gereği BUGÜN ADLANDIRILMAZ). Para yok — şemada currency kolonu yok.
 */
export const STREAK_MILESTONE_DEFS = [
  { day: 7, code: 'ROAD_WEEK', markAsset: 'StreakBadgeT6', titleEn: 'THE WEEK', titleTr: 'HAFTA', rewardClass: 'MARK' },
  { day: 30, code: 'ROAD_MONTH', markAsset: 'StreakBadgeT5', titleEn: 'THE MONTH', titleTr: 'AY', rewardClass: 'MARK' },
  { day: 90, code: 'ROAD_QUARTER', markAsset: 'StreakBadgeT4', titleEn: 'THE QUARTER', titleTr: 'ÇEYREK', rewardClass: 'MARK' },
  { day: 365, code: 'ROAD_YEAR', markAsset: 'StreakBadgeT3', titleEn: 'THE YEAR', titleTr: 'YIL', rewardClass: 'SEALED' },
  { day: 730, code: 'ROAD_SECOND_YEAR', markAsset: 'StreakBadgeT2', titleEn: 'THE SECOND YEAR', titleTr: 'İKİNCİ YIL', rewardClass: 'SEALED' },
  { day: 1280, code: 'ROAD_RANK_ONE', markAsset: 'StreakBadgeT1', titleEn: 'RANK ONE', titleTr: 'BİRİNCİ RÜTBE', rewardClass: 'SEALED' },
] as const;

export async function seedStreakMilestones(prisma: PrismaClient): Promise<void> {
  for (const d of STREAK_MILESTONE_DEFS) {
    await prisma.streakMilestoneDef.upsert({
      where: { day: d.day },
      create: { ...d, active: false },
      // `active` BİLEREK yok: açılmış basamağı seed karartmaz, karanlık olanı açmaz.
      update: { code: d.code, markAsset: d.markAsset, titleEn: d.titleEn, titleTr: d.titleTr, rewardClass: d.rewardClass },
    });
  }
}

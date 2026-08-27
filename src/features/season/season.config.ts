/**
 * SEZON EKONOMİSİNİN TEK KAYNAĞI (2026-08-27)
 *
 * ═══ 🔴 NEDEN VAR ═══════════════════════════════════════════════════════
 * `xpPerTier` DÖRT YERDE yaşıyordu ve ÜÇÜ AYRIŞMIŞTI:
 *   · `seed-season.ts`    1000
 *   · `seed-season-2.ts`  1000
 *   · `seed-season-3.ts`   400   ← düzeltilmiş olan
 *   · DB kolon varsayılanı 1000
 *
 * Yani *"tavan ulaşılamaz"* kusuru BİR KEZ ELLE düzeltildi ve dört ayrı
 * yerden yeniden doğabiliyordu. Sonraki seeder hangisini kopyalarsa —
 * 2/3 ihtimalle kusurlu olanı ([[feedback_hatirlamak_mekanizma_degil]]:
 * kusur ikinci kez olduysa ilk çözüm YORUMDU).
 */

/**
 * Kademe başına HXP — **ÖLÇÜMÜN DAYATTIĞI** sayı, bir tercih değil.
 *
 * S1 ölçümü: 71 kayıtta EN İYİ oyuncu **17.820 HXP**'de kaldı (tier 17/50)
 * — üst 33 kademe hiç görünmedi. `50 × 1000 = 50.000` bir tavan değil,
 * gösterilen ama verilmeyen bir vaatti.
 *
 * `400` ⇒ tavan **20.000**: S1'in en iyisi bunu aşardı, yani merdivenin
 * tepesi ilk kez GERÇEKTEN var olur.
 *
 * ⚠ Bu sabit YALNIZ YENİ sezonları yönetir. Başlamış bir sezonun ekonomisi
 * CANLI BİR SÖZLEŞMEDİR ve geriye dönük değiştirilmez — bkz.
 * `sezonGuncellemeAlanlari`.
 */
export const SEASON_XP_PER_TIER = 400;

/** Kademe sayısı — merdivenin boyu. */
export const SEASON_MAX_TIER = 50;

/**
 * Sezon başlamış mı: `SCHEDULED` DEĞİLSE ya da penceresi açılmışsa.
 *
 * ⚠ İKİ KOŞUL BİRDEN ve bu kasıtlı: yalnız `status`e bakmak, pencereyi
 * açılmış ama durumu henüz devrilmemiş bir sezonu "başlamamış" sayardı
 * (rollover cron'u belirli aralıklarla koşuyor, yani arada bir boşluk VAR).
 */
export function sezonBaslamisMi(
  s: { status: string; startsAt: Date },
  simdi: Date = new Date(),
): boolean {
  return s.status !== 'SCHEDULED' || s.startsAt.getTime() <= simdi.getTime();
}

/** Yeniden-seed'de güncellenebilir alanlar. */
export interface SezonAlanlari {
  title: string;
  startsAt: Date;
  endsAt: Date;
  xpPerTier: number;
  maxTier: number;
  premiumPackKey: string;
}

/**
 * BAŞLAMIŞ SEZONUN EKONOMİSİ EZİLEMEZ.
 *
 * 🔴 Seeder'ların `update` dalı `xpPerTier` · `maxTier` · `startsAt` ·
 * `endsAt` alanlarını KOŞULSUZ yazıyordu. Yani `npx tsx scripts/seed-season-2.ts`
 * komutunu bugün koşan biri, ÖDEMELİ bir premium müşterisi olan CANLI bir
 * sezonun penceresini ve merdivenini yeniden yazardı — ve bunu hiçbir şey
 * söylemezdi.
 *
 * Ve bu, `season-chain.service.ts`de KAYITLI BİR KARARIN ihlali olurdu:
 * *"aktif sezonun ekonomisi CANLI BİR SÖZLEŞMEDİR… ortasında xpPerTier
 * düşürmek herkesi anında tier atlatır ⇒ kusur SCHEDULED sezonda kapatılır."*
 * Karar vardı; onu UYGULAYAN mekanizma yoktu.
 *
 * Başlamış sezonda yalnız **zararsız** alanlar güncellenir: başlık ve
 * paket anahtarı hiçbir oyuncunun hakkını değiştirmez.
 */
export function sezonGuncellemeAlanlari(
  mevcut: { status: string; startsAt: Date } | null,
  istenen: SezonAlanlari,
  simdi: Date = new Date(),
): Partial<SezonAlanlari> {
  if (!mevcut) return istenen;
  if (!sezonBaslamisMi(mevcut, simdi)) return istenen;
  return { title: istenen.title, premiumPackKey: istenen.premiumPackKey };
}

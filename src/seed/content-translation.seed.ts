/**
 * S-07 (2026-08-15) — İÇERİK ÇEVİRİ SEED'İ (ilk dalga: ITEM/GAME description, TR).
 *
 * [K]/[Ç] yasası: adlar ÇEVRİLMEZ (Keyboard, RefineMaster, Simian Blade…
 * envanterde tek dilde yaşar); yalnız betimleyici description satır alır.
 * Eşleme id ile DEĞİL itemCode/gameCode ile — prod id'leri seed id'lerinden
 * farklı olabilir (fix-item-copy dersi). Idempotent: upsert.
 *
 * EN kaynak metinler item.seed.json / game.seed.json'da yaşar; buradaki
 * TR değerleri onların birebir çevirisidir. Kaynak EN değişirse TR burada
 * AYNI COMMIT'te güncellenir (F3.2 teslim sözleşmesinin içerik karşılığı).
 */
import prisma from '../core/config/db';
import logger from '../core/config/logger';

const ITEM_TR: Record<string, string> = {
  ITM_001: 'Düzensizlikten beslenen bir kılıç.',
  ITM_002: 'Ormanın ilk tüccarlarının taşıdığı pala.',
  ITM_003: 'Sokakta dövülmüş. Sade. Etkili.',
  ITM_004: 'Yolundaki her şeyi ezer.',
  ITM_005: 'Sahadan doğrudan para kaldırır.',
  ITM_006: 'Sahayı haşereden temizler.',
  ITM_007: 'Sahadan eşya taşıyıp getirir.',
  ITM_008: 'Kuvvet, kol ile teslim edilir.',
  ITM_009: 'Tahtadan eşya siler.',
  ITM_010: 'Kazığı çakar. İade yok.',
  ITM_011: 'İlk ışığı taşıyan mızrak.',
  REFINE_MASTER:
    'Reforge seviye kapısını açar. O olmadan hedef seviye reforge edilemez. Kendi kapısından muaftır.',
  ITM_013: 'Karşı sinyali karıştırır.',
  ATACK_MASTER: 'Her vuruş eşya seviyesi başına +1 kombo taşır.',
  ITM_015: 'Devreleri iradesine boyun eğdirir.',
  GOLD: 'Oyun içi para birimi.',
  MOMENTUM_LENS: 'Dalgayı, adı konmadan görür.',
  PRISM_REFRACTOR: "Omegatsu faz tabanı 10x'ten eşya seviyesi başına +1x yükselir.",
  CRITICAL_OVERDRIVE: 'Kırmızı çizginin ötesinde daha sakin bir akıl yaşar.',
  // Blok 318 (orkestra eki 3): üç LFA master'ının TR satırı yoktu, TR oyuncu EN görüyordu.
  // EN kaynak `start.ts › seedMasterItems`; söz künye TR şablonuyla aynı rol (KARAR 107 · 109).
  APS_MASTER: 'Her APS vuruşun kombosuna +%100 ekler. APS tavanı eşya seviyesine eşittir.',
  OMEGATSU_MASTER: 'Omegatsu içinde zincir eşya seviyesi kadar katlanır, en az 1x.',
  FIRE_MASTER: "Her 10 APS bir fire yığını ekler. Her fire yığını 0,1 sn'de bir +1 kombo ekler. Ömür 100 sn.",
  // Onay 288 G15 (KARAR 120 a): iki motorlu scroll cümlesi; EN kaynak `master-items.seed.ts` + `start.ts`.
  // Bayt iOS onaylı tablosundan aynen (`DENETIM-TR-ONAY-288.md` «Kesin baytlar»); yeni söz yok.
  REFINEMENT_BOOST_SCROLL:
    "Boost Scroll: teçhizatta her biri +%5 başarı şansı (en çok +%25); klavyede ve Quantum Reforge Master'ında tek Boost Scroll şansı %100 yapar.",
  REFINEMENT_COPY_SCROLL:
    "Copy Scroll feda eşyasının yerine geçer: klavyede ve Quantum Reforge Master'ında her adımda; teçhizatta yalnız Standard'da +9'a kadar — Paragon geçişi ve üstü gerçek feda ister.",
  KEYBOARD:
    'İşlem yapmak için 3. yuvaya kuşan. Her geliştirme seviyesi kaldıraca 1x ekler: Standard +0 = 1x, Paragon +0 = 11x, Ancient +0 = 1.011x, Primal Ancient = 11.011x (tavan).',
  // SK (2.0) eşyaları — EN kaynak `sk-items.seed.ts` (2026-10-06; ad çevrilmez,
  // rol sözleri KARAR 57/59: klavye · kademe · batarya; mod adı Ranked).
  SK_KEYBOARD: 'İşlem klavyen. Kademesi ve seviyesi kaldıracını belirler.',
  SK_MASTER: "Klavye merdiveninin Master'ı. Quantum Reforge onu bir klavye gibi yükseltir.",
  SK_COSMETIC: 'Klavyen için bir kozmetik. Yalnız görünüşü değiştirir, gücü asla.',
  H2O: 'Paketler ve Ranked bataryaları için oyun içi para birimi. Yüzde birlik birimlerle tutulur.',
};

const GAME_TR: Record<string, string> = {
  MINERIFT: 'Taşı kır. Ritmi koru.',
  FIGHTARENA: 'Arenada dur. Darbe al, darbe ver.',
  MERGEFALL: 'Parçalar düşer. Sen onları tek parçaya döversin.',
  MARKET: 'Canlı Veri · Sanal Para · Gerçek Disiplin',
  LFA: 'Laser Focus Again — kombo için vur, laser geliştir, ödülünü topla!',
};

export async function seedContentTranslations() {
  let written = 0;
  let skipped = 0;

  for (const [code, value] of Object.entries(ITEM_TR)) {
    const item = await prisma.item.findFirst({ where: { itemCode: code }, select: { id: true } });
    if (!item) {
      skipped++;
      continue;
    }
    await prisma.contentTranslation.upsert({
      where: {
        entityType_entityId_locale_field: {
          entityType: 'ITEM',
          entityId: item.id,
          locale: 'tr',
          field: 'description',
        },
      },
      update: { value },
      create: {
        entityType: 'ITEM',
        entityId: item.id,
        locale: 'tr',
        field: 'description',
        value,
      },
    });
    written++;
  }

  for (const [code, value] of Object.entries(GAME_TR)) {
    const game = await prisma.game.findFirst({ where: { gameCode: code }, select: { id: true } });
    if (!game) {
      skipped++;
      continue;
    }
    await prisma.contentTranslation.upsert({
      where: {
        entityType_entityId_locale_field: {
          entityType: 'GAME',
          entityId: game.id,
          locale: 'tr',
          field: 'description',
        },
      },
      update: { value },
      create: {
        entityType: 'GAME',
        entityId: game.id,
        locale: 'tr',
        field: 'description',
        value,
      },
    });
    written++;
  }

  logger.info('seed.contentTranslation.done', { written, skipped });
  return { written, skipped };
}

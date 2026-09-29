/**
 * SİSTEM FİYATLARI + ESKİ SATICI KİMLİĞİ — TEK KAYNAK.
 *
 * ═══ 2026-09-28 · h.50 UYGULANDI (M1-E E-S) ══════════════════════════════
 * Sistem eşyaları artık emir defterinde `caravan_trader` SELL emri olarak
 * durmaz; CARAVAN · OFFICIAL (`features/caravan/official`) sabit fiyatla
 * satar, eşleşme motoruna girmez. Bu yüzden şunlar SÖKÜLDÜ: defter derinliği
 * merdiveni (DEPTH · kademeFiyati · hedefKademeler · toplamAdet), saatlik
 * stok işi (`jobs/vendor-restock.job.ts`) ve hesabı kuran tohum
 * (`scripts/seed-vendor-liquidity.ts`).
 *
 * KALANLAR:
 *  · `GOLD_PRICES` — resmi mağazanın ekipman fiyatları (tek kaynak; envanter
 *    kanal haritası da aynı nesneyi okur).
 *  · `VENDOR_ID` — YALNIZ ESKİ SATIRLARI TANIMAK İÇİN: üretim veritabanında
 *    bu hesabın emirleri M9'daki silmeye kadar durur; pazar satırı onları
 *    `sellerKind: 'VENDOR'` diye işaretlemeye devam eder (oyuncu sanılmasın).
 *    Yeni kod bu kimlikle emir KURMAZ (nöbet: jobs-are-scheduled sökümü).
 */

/** Eski sistem satıcı hesabı — `caravan_trader` (yalnız eski satırları tanımak için). */
export const VENDOR_ID = 'system_caravan_trader';

/**
 * Item başına Gold referans fiyatı (kademe 1). Kaynak: bootstrap-market
 * referansları (FireMaster 35) + tier mantığı (Omegatsu geç-oyun ustası).
 *
 * ⚠ BU HARİTA MAĞAZANIN TAMAMI DEĞİLDİR. Doktrin hatları (BUSHIDO_*,
 * TEMPEST_*, TETSU_*) `caravan-official.katalog.ts` › DOKTRIN_FIYATLARI'nda.
 */
export const GOLD_PRICES: Record<string, number> = {
  // LFA ustaları (çekirdek ilerleme ekipmanı)
  FIRE_MASTER: 35,
  REFINE_MASTER: 40,
  ATACK_MASTER: 45,
  APS_MASTER: 55,
  OMEGATSU_MASTER: 90,
  // Crypto ekipmanı
  KEYBOARD: 30,
  // Aksesuarlar
  MOMENTUM_LENS: 50,
  PRISM_REFRACTOR: 50,
  CRITICAL_OVERDRIVE: 60,
  // Tüketilebilir scroll'lar
  REFINEMENT_BOOST_SCROLL: 15,
  REFINEMENT_COPY_SCROLL: 20,
  // Koleksiyon silahları (ITM_*)
  ITM_001: 25, // Chaos Blade
  ITM_002: 8, // Maymun Kılıcı
  ITM_003: 6,
  ITM_004: 12,
  ITM_005: 15,
  ITM_006: 6,
  ITM_007: 18,
  ITM_008: 10,
  ITM_009: 12,
  ITM_010: 10,
  ITM_011: 20,
  ITM_013: 14,
  ITM_015: 14,
};

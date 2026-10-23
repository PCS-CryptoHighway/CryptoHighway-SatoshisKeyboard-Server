/**
 * PAZAR YALNIZ +0 — ilan kapısının söz ve metni (DERSLER KARAR 130 a · Blok 425a).
 *
 * Pazar seviye taşımaz: çift ve emir eşya koduna bağlıdır, rezervasyon ve teslim
 * hep +0 satırıdır (`market.deployment.service.ts` SELL rezervasyonu,
 * `matching.engine.ts` teslim). Seçilen satır +N ise ilan AÇILMAZ: yoksa +N
 * diye +0 satılır (ölçüm 424 P2). Seviyeli pazar ayrı bir özellik kararıdır.
 *
 * Metin onay 101 ile onaylı (DENETIM-TR-ONAY-101: «Standard +0», «listelenir», kademe/seviye);
 * defter `tests/marketplace/pazar-seviye-425.defter.ts`. Yazan onaylamaz.
 */
export const SEVIYELI_ILAN_KODU = 'LEVELED_ITEM_NOT_TRADABLE';

export const SEVIYELI_ILAN_METNI =
  'Only Standard +0 items can be listed on the market. Items of a higher tier or level stay in your inventory.';

export const SEVIYELI_ILAN_METNI_TR =
  'Pazarda yalnız Standard +0 eşya listelenir. Kademesi ya da seviyesi daha yüksek eşya envanterinde kalır.';

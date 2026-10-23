/**
 * PAZAR YALNIZ +0 — ilan kapısının söz ve metni (DERSLER KARAR 130 a · Blok 425a).
 *
 * Pazar seviye taşımaz: çift ve emir eşya koduna bağlıdır, rezervasyon ve teslim
 * hep +0 satırıdır (`market.deployment.service.ts` SELL rezervasyonu,
 * `matching.engine.ts` teslim). Seçilen satır +N ise ilan AÇILMAZ: yoksa +N
 * diye +0 satılır (ölçüm 424 P2). Seviyeli pazar ayrı bir özellik kararıdır.
 *
 * Metin yeni bayttır → onay 99 okur (orkestra). Yazan onaylamaz.
 */
export const SEVIYELI_ILAN_KODU = 'LEVELED_ITEM_NOT_TRADABLE';

export const SEVIYELI_ILAN_METNI =
  'Only +0 items can be sold on the market. Upgraded items stay in your inventory.';

export const SEVIYELI_ILAN_METNI_TR =
  'Pazarda yalnız +0 eşya satılır. Yükseltilmiş eşya envanterinde kalır.';

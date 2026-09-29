/**
 * CARAVAN · OFFICIAL — sistemin resmi mağazası, TEK KATALOG (plan §0.4 h.50,
 * Reader 2026-09-25 "olur"; M1E-MIMARI-NOTU §2.3, E-S · 2026-09-28).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Sistemin sattığı eşyalar bugüne kadar `caravan_trader` adlı bir hesabın
 * oyuncu emirleriyle AYNI defterde duran SELL emirleriydi; eşleşme motoru
 * onları oyuncu emirleriyle birlikte dolduruyordu. Bu, fiilen kurgusal bir
 * piyasa yapıcıdır (§0.3 yasak) ve Item Terminal'i "yalnız gerçek oyuncular"
 * olmaktan çıkarıyordu. KARAR: sistemin eşyaları ayrı resmi mağazada, SABİT
 * fiyatla, eşleşme motoruna girmeden satılır; `caravan_trader` ve saatlik
 * stok işi sökülür; eksilen eşya 0; alınan eşya oyuncular arası satılabilir.
 *
 * ═══ KATALOG ═════════════════════════════════════════════════════════════
 *  · EKİPMAN (24): `GOLD_PRICES` — vitrinin taban fiyatı (eski merdivenin
 *    1. kademesi). Kaynak tek: `vendor-liquidity.config.ts` (envanter kanal
 *    haritası da aynı nesneyi okur).
 *  · DOKTRİN (15): Bushidō · Tempest · Tetsu hatları. Fiyatlar eskiden
 *    yalnız `scripts/seed-{bushido,tempest,tetsu}-line.ts` gövdesinde
 *    yaşıyordu ve oradan vendor emrine yazılıyordu; tohum artık emir
 *    kurmuyor, fiyat BURADA ve tohumlar buradan okur.
 * Stok YOK: resmi mağaza sistemin kendisidir, adet basar; kıtlık iddiası yok.
 */
import { GOLD_PRICES } from '../../marketplace/vendor/vendor-liquidity.config';

/** Her satırın rozeti (rozet rolü, iOS `SKRozet`). */
export const RESMI_ROZET = 'CARAVAN · OFFICIAL';

/** Tek alımda en çok adet — yanlış dokunuşla büyük Gold kaybını sınırlar. */
export const RESMI_AZAMI_ADET = 10;

export type ResmiHat = 'EQUIPMENT' | 'DOCTRINE';

/** Doktrin hatlarının Gold fiyatı (hat başına 25.000 → 120.000). */
export const DOKTRIN_FIYATLARI: Readonly<Record<string, number>> = {
  BUSHIDO_ENSO_BRUSH: 25_000,
  BUSHIDO_FUDO_EMBER: 40_000,
  BUSHIDO_IKKEN_TAIKO: 60_000,
  BUSHIDO_ZANSHIN_BLADE: 90_000,
  BUSHIDO_MUSHIN_KEYS: 120_000,
  TEMPEST_DENKO_COIL: 25_000,
  TEMPEST_SUSANOO_BANNER: 40_000,
  TEMPEST_KAMINARI_DRUM: 60_000,
  TEMPEST_RAIKO_FANG: 90_000,
  TEMPEST_ARASHI_KEYS: 120_000,
  TETSU_ANVIL: 25_000,
  TETSU_HAMMER: 40_000,
  TETSU_CHAIN: 60_000,
  TETSU_BRAND: 90_000,
  TETSU_CORE: 120_000,
};

export type ResmiSatir = { itemCode: string; priceGold: number; line: ResmiHat };

/**
 * Katalog ÇALIŞMA ZAMANINDA türetilir (kopya liste yok): `GOLD_PRICES`
 * değişirse mağaza da değişir.
 */
export function resmiKatalog(): ResmiSatir[] {
  return [
    ...Object.entries(GOLD_PRICES).map(([itemCode, priceGold]) => ({
      itemCode,
      priceGold,
      line: 'EQUIPMENT' as const,
    })),
    ...Object.entries(DOKTRIN_FIYATLARI).map(([itemCode, priceGold]) => ({
      itemCode,
      priceGold,
      line: 'DOCTRINE' as const,
    })),
  ];
}

export function resmiSatir(itemCode: string): ResmiSatir | null {
  const kod = itemCode.trim().toUpperCase();
  return resmiKatalog().find(s => s.itemCode === kod) ?? null;
}

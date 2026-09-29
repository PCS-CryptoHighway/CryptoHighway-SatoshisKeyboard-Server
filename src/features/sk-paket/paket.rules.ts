/**
 * SK PAKET — saf kurallar (M2 · S2-c, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `M2-MIMARI-NOTU.md` §4.3 · §9 D4. Oranlar, fiyatlar ve %85 prototipten
 * AYNEN (`sk-klavye/packs.rules.ts`); burası yalnız onları SUNUCU BİRİMİNE
 * çevirir ve geri alım penceresini tanımlar.
 *
 *  · Birim: gold tam sayı, H2O **centi** (`para.rules` `H2O_UNIT_SCALE`).
 *    Prototipin 0,2 H2O zincir ücreti ve 25,5 H2O geri alımı centi'de tam
 *    sayıdır (20 · 2 550); yuvarlama `h2odanCenti` ile tek yerde.
 *  · KEYS fiyatı prototipte var ama M2'de ÇİZİLMEZ (h.42: KEYS basımı M3;
 *    §9 D8 yapılmamış şey görünmez) — `PAKET_PARALARI` yalnız gold/H2O.
 *  · Geri alım: prototipte süre YOK — "yalnız açılış anında; eşyayı tutunca
 *    teklif biter". Sunucu KEEP'i bilmez; "an" = `GERI_ALIM_PENCERESI_MS` +
 *    yalnız SON açılış + ödül dokunulmamış. Kaynak: §9 D4 "%85 geri alım
 *    yalnız o açılışta ve kısa".
 *
 * ⚠ SAF KURAL DOSYASI (`sk_saf_kural_guard`): ithal yalnız `sk-*`; saat
 *   dışarıdan gelir.
 */

import { h2odanCenti } from '../sk-cekirdek/para.rules'
import { COSMETIC_BY_ID, type CosmeticKind, type Rarity } from '../sk-klavye/cosmetics.rules'
import { BUYBACK_RATE, PACKS, buybackAmount, type OddsRow, type PackDef } from '../sk-klavye/packs.rules'

/** M2'de açılabilen paralar (KEYS M3). */
export const PAKET_PARALARI = ['gold', 'h2o'] as const
export type PaketParasi = (typeof PAKET_PARALARI)[number]

/** Geri alım penceresi — açılıştan sonra 60 sn (§9 D4 "kısa"; prototipte süre yok). */
export const GERI_ALIM_PENCERESI_MS = 60_000

/** Oyuncu yüzeyindeki oran toplamı (bps). */
export const ORAN_TOPLAMI_BPS = 10_000

export { BUYBACK_RATE }

/** Prototip biriminden (gold · H2O) sunucu birimine (gold · centi-H2O). */
export function sunucuBirimi(miktar: number, para: PaketParasi): number {
  return para === 'h2o' ? h2odanCenti(miktar) : Math.round(miktar)
}

/** Bir paketin o paradaki fiyatı, zincir ücreti ve geri alım tutarı — sunucu biriminde. */
export function paketBedeli(pack: PackDef, para: PaketParasi): { price: number; chainFee: number; buyback: number } {
  return {
    price: sunucuBirimi(pack.price[para], para),
    chainFee: sunucuBirimi(pack.chainFee[para], para),
    buyback: sunucuBirimi(buybackAmount(pack, para), para),
  }
}

export interface PaketOranDTO {
  id: string
  label: string
  weightBps: number
  rarity: Rarity
}

export interface PaketDTO {
  id: PackDef['id']
  name: string
  blurb: string
  price: Record<PaketParasi, number>
  chainFee: Record<PaketParasi, number>
  buyback: Record<PaketParasi, number>
  odds: PaketOranDTO[]
}

function paralarla<T>(f: (p: PaketParasi) => T): Record<PaketParasi, T> {
  return Object.fromEntries(PAKET_PARALARI.map((p) => [p, f(p)])) as Record<PaketParasi, T>
}

/** `GET /sk/packs` — oranlar YALNIZ buradan (istemcide sabit yok). */
export function paketKatalogu(): PaketDTO[] {
  return PACKS.map((pack) => ({
    id: pack.id,
    name: pack.name,
    blurb: pack.blurb,
    price: paralarla((p) => paketBedeli(pack, p).price),
    chainFee: paralarla((p) => paketBedeli(pack, p).chainFee),
    buyback: paralarla((p) => paketBedeli(pack, p).buyback),
    odds: pack.odds.map((r) => ({ id: r.id, label: r.label, weightBps: r.weightBps, rarity: r.rarity })),
  }))
}

export type PaketOdulu =
  | { type: 'scrolls'; copy: number; boost: number }
  | { type: 'cosmetic'; cosmeticId: string; name: string; kind: CosmeticKind; rarity: Rarity; serial: number; season: number }

/** Kozmetik ödülün yüzeydeki hâli (kimlikten; katalogda yoksa null). */
export function kozmetikOdulu(cosmeticId: string, serial: number, season: number): PaketOdulu | null {
  const def = COSMETIC_BY_ID[cosmeticId]
  if (!def) return null
  return { type: 'cosmetic', cosmeticId: def.id, name: def.name, kind: def.kind, rarity: def.rarity, serial, season }
}

/** Oran satırı kimliğinden satır (katalogda yoksa undefined). */
export function oranSatiri(pack: PackDef, oddsId: string): OddsRow | undefined {
  return pack.odds.find((r) => r.id === oddsId)
}

/**
 * Geri alımın GERÇEK kapanış anı: açılış + pencere; daha yeni bir açılış
 * geldiyse onun anı (yalnız son açılış satılabilir). Yüzey bu anı gösterir.
 */
export function geriAlimSonu(acilisMs: number, sonrakiAcilisMs: number | null): number {
  const pencere = acilisMs + GERI_ALIM_PENCERESI_MS
  return sonrakiAcilisMs == null ? pencere : Math.min(pencere, sonrakiAcilisMs)
}

/** Geri alım bu an açık mı (son açılış olduğu ve satılmadığı çağırandan). */
export function geriAlimAcik(nowMs: number, buybackUntilMs: number): boolean {
  return nowMs < buybackUntilMs
}

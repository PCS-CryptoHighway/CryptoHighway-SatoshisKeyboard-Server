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
 *  · KEYS (S2-k, 2026-10-02): M2'de çizilmiyordu (h.42: KEYS basımı M3; §9
 *    D8). M3 S3-A KEYS defterini kurdu (`SkWallet.keyUnits`) → prototipin
 *    üçüncü sütunu AYNEN döner: Scroll 1,5 · Cosmetic 2,5 KEYS + 0,01 zincir
 *    ücreti; birim keyUnits (`KEY_PER_KEYS`, 1 KEYS = 1e8). Geri alım prototipin
 *    `buybackAmount`ı (iki haneye yuvarlı KEYS → 1,27 / 2,13). Paket oyun içi
 *    KEYS'le açılır; Core NFT / zincir ÇİZİLMEZ (D8).
 *  · KEYS sütunu yüklemi (DERSLER KARAR 55, 2026-10-02): `PAKET_PARALARI`
 *    üç parayı TANIR, ama katalog `keys`i YALNIZ `keysAcik` doğruyken taşır
 *    (çağıran `sk-kesim/kesim.kaynak` › `keysKazanilir()` verir: KEYS ödeyen
 *    bir kulvar açık mı; sahibi `sk-craft-kulvar`). Yanlışken `price/chainFee/buyback` kayıtlarında
 *    `keys` anahtarı YOKTUR — istemci sabit para listesi tutmaz, kataloğun
 *    verdiğini çizer. Fiyat, ücret, %85 aynen (KARAR 10).
 *  · Hediye paketi (S2-k): cüzdan başına bir kez ücretsiz Cosmetic Pack
 *    (prototip `openPack({ gift })`); geri alımı `giftPackValueGold`un %85'i
 *    gold (prototip `Crate` `refund`).
 *  · Geri alım: prototipte süre YOK — "yalnız açılış anında; eşyayı tutunca
 *    teklif biter". Sunucu KEEP'i bilmez; "an" = `GERI_ALIM_PENCERESI_MS` +
 *    yalnız SON açılış + ödül dokunulmamış. Kaynak: §9 D4 "%85 geri alım
 *    yalnız o açılışta ve kısa".
 *
 * ⚠ SAF KURAL DOSYASI (`sk_saf_kural_guard`): ithal yalnız `sk-*`; saat
 *   dışarıdan gelir.
 */

import { h2odanCenti } from '../sk-cekirdek/para.rules'
import { DEMO, KEY_PER_KEYS } from '../sk-cekirdek/sk.config'
import { COSMETIC_BY_ID, type CosmeticKind, type Rarity } from '../sk-klavye/cosmetics.rules'
import { BUYBACK_RATE, PACKS, buybackAmount, type OddsRow, type PackDef } from '../sk-klavye/packs.rules'

/** Paketin açılabildiği paralar — prototipin üç sütunu (S2-k: KEYS döndü). */
export const PAKET_PARALARI = ['gold', 'h2o', 'keys'] as const
export type PaketParasi = (typeof PAKET_PARALARI)[number]

/** Katalogda görünen paralar — `keys` yalnız KEYS kazanılabilirken (KARAR 55 b–c). */
export function katalogParalari(keysAcik: boolean): readonly PaketParasi[] {
  return keysAcik ? PAKET_PARALARI : PAKET_PARALARI.filter((p) => p !== 'keys')
}

/** Geri alım penceresi — açılıştan sonra 60 sn (§9 D4 "kısa"; prototipte süre yok). */
export const GERI_ALIM_PENCERESI_MS = 60_000

/** Oyuncu yüzeyindeki oran toplamı (bps). */
export const ORAN_TOPLAMI_BPS = 10_000

export { BUYBACK_RATE }

/** Prototip biriminden (gold · H2O · KEYS) sunucu birimine (gold · centi-H2O · keyUnits). */
export function sunucuBirimi(miktar: number, para: PaketParasi): number {
  if (para === 'h2o') return h2odanCenti(miktar)
  if (para === 'keys') return Math.round(miktar * KEY_PER_KEYS)
  return Math.round(miktar)
}

/** Hediye paketi yalnız Cosmetic Pack (prototip `gift && packId !== 'cosmetic'` → reddedilir). */
export const HEDIYE_PAKETI: PackDef['id'] = 'cosmetic'

/** Hediye paketinin değeri ve geri alımı (gold) — prototip `DEMO.packs.giftPackValueGold` × %85. */
export function hediyeBedeli(): { valueGold: number; buyback: number } {
  const deger = DEMO.packs.giftPackValueGold
  return { valueGold: deger, buyback: sunucuBirimi(Math.round(deger * BUYBACK_RATE * 100) / 100, 'gold') }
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

export type PaketFiyatlari = Record<Exclude<PaketParasi, 'keys'>, number> & { keys?: number }

export interface PaketDTO {
  id: PackDef['id']
  name: string
  blurb: string
  /**
   * gold tam · h2o centi · keys keyUnits (S2-k). `keys` isteğe bağlı: yalnız
   * KEYS kazanılabilirken var (KARAR 55 c); yokken anahtar hiç yazılmaz.
   */
  price: PaketFiyatlari
  chainFee: PaketFiyatlari
  buyback: PaketFiyatlari
  odds: PaketOranDTO[]
  /**
   * S2-k · hediye paketi — yalnız Cosmetic Pack'te dolu: bu oyuncu için hâlâ
   * açılabilir mi + değeri ve gold geri alımı. Scroll Pack'te null.
   */
  gift: { available: boolean; valueGold: number; buyback: number } | null
}

/**
 * `GET /sk/packs` — oranlar YALNIZ buradan (istemcide sabit yok).
 * `hediyeAcilabilir`: oyuncunun hediye paketi hâlâ açılabilir mi (çağırandan).
 * `keysAcik`: `keysKazanilir()` (çağırandan; varsayılan kapalı — KARAR 55 b).
 */
export function paketKatalogu(hediyeAcilabilir = false, keysAcik = false): PaketDTO[] {
  const paralar = katalogParalari(keysAcik)
  const paralarla = (f: (p: PaketParasi) => number) =>
    Object.fromEntries(paralar.map((p) => [p, f(p)])) as PaketFiyatlari
  return PACKS.map((pack) => ({
    id: pack.id,
    name: pack.name,
    blurb: pack.blurb,
    price: paralarla((p) => paketBedeli(pack, p).price),
    chainFee: paralarla((p) => paketBedeli(pack, p).chainFee),
    buyback: paralarla((p) => paketBedeli(pack, p).buyback),
    odds: pack.odds.map((r) => ({ id: r.id, label: r.label, weightBps: r.weightBps, rarity: r.rarity })),
    gift: pack.id === HEDIYE_PAKETI ? { available: hediyeAcilabilir, ...hediyeBedeli() } : null,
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

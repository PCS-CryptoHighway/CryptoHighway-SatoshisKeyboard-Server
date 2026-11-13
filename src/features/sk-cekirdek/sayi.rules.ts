/**
 * Oyuncu metnindeki SAYI — her dil kendi kuralıyla (KARAR 52 a, i · 2026-10-02)
 *
 *   · Sunucunun kurduğu her oyuncu sayısı (piyasa fiyatı, Gold, KEYS, H2O,
 *     adet, yüzde) buradan geçer; sanal $ `para.rules.ts › sanalDolarMetni`
 *     (aynı ayraçlarla). Depo başına TEK biçimleyici (not §2 D8).
 *   · Dil = oyuncunun seçili dili (`req.locale`), cihaz bölgesi değil (b).
 *     `dil` ZORUNLU: varsayılan TR cümlede sessizce en-US bırakırdı.
 *   · Ayraç CLDR: EN `1,234.5` · TR `1.234,5`. Eksi ASCII `-` (d). Yüzde EN
 *     `+9.38%` · TR `+%9,38` (CLDR tr'de `%` önde).
 *   · Yuvarlama: yarım sıfırdan uzağa, sayının KESİN ikili değeri üzerinde
 *     (`toFixed`). `Intl` ayraçta aynıdır ama rakamı en kısa ondalık yazımdan
 *     yuvarlar; ikisi yalnız ikili-yarım kenarında ayrılır (1.005 → kural
 *     `1.00`, Intl `1.01`) — kural kesin değerdir, vektör bunu sabitler.
 *     Sıfıra yuvarlanan negatif `-` taşımaz.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma`/`express` yok, saat yok
 *   (`tools/nobet/sk_saf_kural_guard.py`).
 */

export type SayiDili = 'en' | 'tr'

/** CLDR ayraçları (KARAR 52 a). */
export const AYRAC: Readonly<Record<SayiDili, { binlik: string; ondalik: string }>> = {
  en: { binlik: ',', ondalik: '.' },
  tr: { binlik: '.', ondalik: ',' },
}

/** Tam sayı basamaklarını (`'1234567'`) gruplar. */
export function grupla(tamsayi: number | string, binlik: string): string {
  return String(tamsayi).replace(/\B(?=(\d{3})+(?!\d))/g, binlik)
}

export interface Hane {
  /** En az ondalık hane (sondaki sıfır buraya kadar kalır). Varsayılan 0. */
  min?: number
  /** En çok ondalık hane. Varsayılan `max(min, 2)`. */
  max?: number
}

/**
 * Sayı → `1,234.5` (EN) · `1.234,5` (TR). `isaretli` iken pozitif `+` alır
 * (sıfır işaretsiz, `Intl` `exceptZero`). Sonlu değilse `—`.
 */
export function sayiMetni(n: number, dil: SayiDili, hane: Hane = {}, isaretli = false): string {
  if (!Number.isFinite(n)) return '—'
  const min = hane.min ?? 0
  const max = Math.max(hane.max ?? Math.max(min, 2), min)
  const [tam, kesirHam = ''] = Math.abs(n).toFixed(max).split('.')
  let kesir = kesirHam
  while (kesir.length > min && kesir.endsWith('0')) kesir = kesir.slice(0, -1)
  const sifir = /^0*$/.test(tam + kesir)
  const isaret = sifir ? '' : n < 0 ? '-' : isaretli ? '+' : ''
  const { binlik, ondalik } = AYRAC[dil]
  return isaret + grupla(tam, binlik) + (kesir ? ondalik + kesir : '')
}

/**
 * Prototip `priceDigits` (iOS `SKSanalDolar.fiyatBasamagi`): ≥ 1 → 2 · ≥ 0,01 → 5 · altı 8.
 * KARAR 154 (a): 1–1000 bandı 3 → 2 hane (`$80.770` binlik gibi okunuyordu; SOL adımı 0,01).
 */
export function fiyatBasamagi(fiyat: number): number {
  const p = Math.abs(fiyat)
  if (p >= 1000) return 2
  if (p >= 1) return 2
  if (p >= 0.01) return 5
  return 8
}

/**
 * Piyasa fiyatının SAYISI (`$` yok — cümle `$`ı kendi koyar): EN `81,108.11`
 * · `101.19` · TR `81.108,11` · `101,19`. Hane `fiyatBasamagi`.
 */
export function fiyatSayisi(fiyat: number, dil: SayiDili): string {
  const b = fiyatBasamagi(fiyat)
  return sayiMetni(fiyat, dil, { min: b, max: b })
}

/** Yüzde (girdi yüzde birimi: 9.38 = %9,38), işaretli: EN `+9.38%` · `-1.20%` · TR `+%9,38` · `-%1,20`. */
export function yuzdeMetni(yuzde: number, dil: SayiDili, hane = 2): string {
  if (!Number.isFinite(yuzde)) return '—'
  const govde = sayiMetni(Math.abs(yuzde), dil, { min: hane, max: hane })
  const sifir = !/[1-9]/.test(govde)
  const isaret = sifir ? '' : yuzde < 0 ? '-' : '+'
  return dil === 'tr' ? `${isaret}%${govde}` : `${isaret}${govde}%`
}

/**
 * Grafik EKSENİ sayısı (K6 notu §3.2): hane grafik başına SABİT (çağıran
 * `fiyatBasamagi(son kapanış)` verir) — etiket başına değişmez; `$` yok
 * (eksen ölçektir, K6-a). İstemcilerin eksen JS biçimleyicisi bu vektörü tutar.
 */
export function eksenSayisi(n: number, dil: SayiDili, hane: number): string {
  return sayiMetni(n, dil, { min: hane, max: hane })
}

/**
 * KALDIRAÇ (KARAR 62 a, b): sayı + küçük ASCII `x`, sonda, boşluksuz. EN
 * `1.0x` · `250x` · TR `1,0x` · `250x`. `hane` bugünkü hane sayısını korur
 * (kesirli kaldıraç 1, tam sayı yazan yer 0). Sonlu değilse `—`.
 */
export function kaldiracMetni(x: number, dil: SayiDili, hane = 1): string {
  if (!Number.isFinite(x)) return '—'
  return sayiMetni(x, dil, { min: hane, max: hane }) + 'x'
}

/**
 * Kaldıraç DIŞI ÇARPAN (KARAR 62 c): adet, kombo/zincir, Arcade kazanırsa,
 * seri, ödül/gün çarpanı, ATR katı, nadirlik — aynı glif, sonda `x`; `×` ve
 * önde x yazılmaz. Varsayılan 0–2 hane (sondaki sıfır düşer): EN `1.47x` ·
 * `3x` · TR `1,47x` · `3x`. Aritmetik "a × b" bu işlevin işi değildir.
 */
export function carpanMetni(x: number, dil: SayiDili, hane: Hane = { min: 0, max: 2 }): string {
  if (!Number.isFinite(x)) return '—'
  return sayiMetni(x, dil, hane) + 'x'
}

/**
 * Ondalık DİZE (`'84409.83'`, `Decimal.toFixed`, coin miktarı `'1234.56789012'`)
 * → dilin ayracıyla, float'a çevirmeden (hane ve değer bayt bayt korunur):
 * EN `84,409.83` · TR `84.409,83`. Sayı biçiminde değilse olduğu gibi döner
 * (uydurma yok, sessiz boş da yok).
 */
export function sayiDizesiMetni(dize: string, dil: SayiDili): string {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(dize.trim())
  if (!m) return dize
  const [, eksi, tam, kesir] = m
  const sifir = /^0*$/.test(tam + (kesir ?? ''))
  const { binlik, ondalik } = AYRAC[dil]
  return (eksi && !sifir ? '-' : '') + grupla(tam.replace(/^0+(?=\d)/, ''), binlik) + (kesir ? ondalik + kesir : '')
}

/**
 * Bildirim yuvası için iki dilli değer (`render-string` yerel haritası,
 * `periyotEtiketi` deseni): cihaz kendi dilinin sayısını okur.
 */
export function ikiDilde(yaz: (dil: SayiDili) => string): Readonly<Record<'en-US' | 'tr-TR', string>> {
  return { 'en-US': yaz('en'), 'tr-TR': yaz('tr') }
}

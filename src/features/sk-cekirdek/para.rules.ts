/**
 * Sanal $ ↔ P1X (h.34 KARAR, Reader 2026-09-24; `HUKUMLER-KARAR-DOSYASI.md` §1)
 *
 *   · 100 P1X = 1 sanal $. Oyuncu yalnız "$" görür; defter P1X'te, tamsayı
 *     (`memoryCore.service.ts` › `p1xTamsayiOlmali`). Adı görünmez.
 *   · Hesap bağlanınca 10.000 $ başlangıç paketi (1.000.000 P1X).
 *   · Aktarım SERBEST: havuz kilidi yok ("serbest olsun"); paket MAIN'e iner.
 *   · Bağlama şartı durur: misafir paket almaz (para basmayı kapatan kesik).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma`/`express` yok, saat yok
 *   (`tools/nobet/sk_saf_kural_guard.py`).
 */

import { AYRAC, grupla, type SayiDili } from './sayi.rules'

export const P1X_PER_DOLAR = 100

/** h.34: hesap bağlanınca verilen başlangıç paketi, sanal $. */
export const BASLANGIC_PAKETI_DOLAR = 10_000

/**
 * Sanal $ → P1X. P1X TAMSAYIDIR: kuruşun altı yuvarlanır (en yakın); negatif
 * ya da sonlu olmayan tutar hata — para uydurulmaz, sessizce de düşmez.
 */
export function dolardanP1x(usd: number): number {
  if (!Number.isFinite(usd) || usd < 0) throw new RangeError(`invalid usd amount: ${usd}`)
  return Math.round(usd * P1X_PER_DOLAR)
}

export function p1xtenDolar(p1x: number): number {
  return p1x / P1X_PER_DOLAR
}

/**
 * Oyuncunun seçili dili (KARAR 52 b) ve CLDR ayraçları — tek kaynak
 * `sayi.rules.ts` (sanal $ ile öteki sayılar aynı ayraçla yazılır).
 */
export type ParaDili = SayiDili

/**
 * CLDR kısa biçim harfleri (KARAR 52 f): EN `$1.2K` · TR `$1,2 B`. TR'de
 * sayı ile harf arasındaki boşluk CLDR'deki gibi BÖLÜNMEZ (U+00A0): satır
 * sonunda `$1,2` ile `Mn` ayrılmaz. Node `Intl('tr-TR')` aynısını basar.
 */
const KISA_HARF: Readonly<Record<ParaDili, readonly string[]>> = {
  en: ['', 'K', 'M', 'B', 'T'],
  tr: ['', '\u00A0B', '\u00A0Mn', '\u00A0Mr', '\u00A0Tn'],
}

/** Tamsayı bölme, −∞'a doğru (negatif tutar küçük görünmez). `%` tamsayıda kesin. */
function asagiBol(a: number, b: number): number {
  const kalan = ((a % b) + b) % b
  return (a - kalan) / b
}

/**
 * Oyuncuya giden METİNDEKİ tutar: P1X → sanal $ (P1X adı yok), oyuncunun
 * dilinin kuralıyla (KARAR 52 · `KARAR-NOTU-SANAL-DOLAR-2026-10-02.md` §3):
 *   EN `$10,000.00` · `-$0.75`   TR `$10.000,00` · `-$0,75`
 * `$` iki dilde önde, boşluksuz (c); eksi ASCII `-` (d); her zaman iki hane
 * (e); sonlu değilse `—` (sayı uydurulmaz). 1 P1X = 1 cent ⇒ bölme yok,
 * kayıp yok. `dil` ZORUNLU: varsayılan olsaydı TR cümlede sessizce en-US
 * kalırdı (bulgunun kendisi). Aynı vektör tablosu iOS/RN/web'de (not §4).
 */
export function sanalDolarMetni(p1x: number, dil: ParaDili): string {
  if (!Number.isFinite(p1x)) return '—'
  const { binlik, ondalik } = AYRAC[dil]
  const cent = Math.round(Math.abs(p1x))
  const dolar = grupla(Math.floor(cent / P1X_PER_DOLAR), binlik)
  const kurus = String(cent % P1X_PER_DOLAR).padStart(2, '0')
  return (p1x < 0 && cent !== 0 ? '-' : '') + '$' + dolar + ondalik + kurus
}

/**
 * İşaretli sanal $ (`SANAL-DOLAR-ISTEMCI-KURALI.md` `isaretli` · iOS
 * `SKSanalDolar.isaretli`): EN `+$0.75` · `-$0.75` · TR `+$0,75` · `-$0,75`;
 * SIFIRDA `+` (`+$0.00` — kural dosyasının vektörü, KARAR 52). Sonlu
 * değilse `—`. Vektör: `sanal-dolar-vektorleri.json` › `isaretli`.
 */
export function isaretliSanalDolarMetni(p1x: number, dil: ParaDili): string {
  const m = sanalDolarMetni(p1x, dil)
  return m === '—' || m.startsWith('-') ? m : '+' + m
}

/**
 * PnL tutarı (#506 · iOS `SKSanalDolar.pnl` · KARAR 160 c): `isaretli` ile
 * aynı, yalnız cent'e SIFIR yuvarlanan tutar (0, ±0,4 P1X) işaretsiz
 * `$0.00` / `$0,00` — renk de nötr (iOS `yon` 0). Yüzde (`yuzdeMetni`) ile
 * aynı kural. Vektör: `sanal-dolar-vektorleri.json` › `pnl`.
 */
export function pnlSanalDolarMetni(p1x: number, dil: ParaDili): string {
  return Number.isFinite(p1x) && Math.round(Math.abs(p1x)) === 0 ? sanalDolarMetni(p1x, dil) : isaretliSanalDolarMetni(p1x, dil)
}

/**
 * Kısa büyüklük (KARAR 52 f): EN `$1.2K · $1.2M · $3.4B` · TR `$1,2 B ·
 * $1,2 Mn · $3,4 Mr`. Yalnız ayraç ve harf CLDR'den; yuvarlama YÖNÜ bizim:
 * SAYI POLİTİKASI §7b.5 — aşağı (−∞), `Intl`in yuvarlaması kullanılmaz
 * ($1.25M → `$1.2M`, `$1.3M` değil). iOS `SKSanalDolar.kisa` ile aynı
 * kurallar: $1000 altı ondalıksız tam sayı (aşağı), bir ondalık, `.0`/`,0`
 * düşer, negatifte `-$`. Tek fark (bilerek): iOS negatifte 999.9'a kırpar
 * (`-$999.9K`), burada `Intl` gibi kademe atlar (`-$1M`) — kırpma kaybı
 * küçük gösterir. Kesin tamsayı aritmetiği (cent), float yuvarlaması yok.
 */
export function sanalDolarKisaMetni(p1x: number, dil: ParaDili): string {
  if (!Number.isFinite(p1x)) return '—'
  const cent = Math.round(p1x)
  const dolar = asagiBol(cent, P1X_PER_DOLAR)
  const isaret = dolar < 0 ? '-' : ''
  const mutlak = Math.abs(dolar)
  if (mutlak < 1000) return isaret + '$' + mutlak
  const harfler = KISA_HARF[dil]
  let kademe = Math.min(Math.floor((String(mutlak).length - 1) / 3), harfler.length - 1)
  // Onda birler: cent ÷ 10^(3·kademe + 1), −∞'a.
  let onda = asagiBol(cent, 10 ** (3 * kademe + 1))
  // Negatifte −∞'a yuvarlama 1000.0'a varabilir (-$999,950 → -1000.0K):
  // kademe ATLAR (-$1M). 999.9'a kırpmak kaybı küçük gösterirdi (§7b.5);
  // pozitif tutar aşağı yuvarlandığından buraya hiç varmaz. `Intl` aynısı.
  if (Math.abs(onda) >= 10_000 && kademe < harfler.length - 1) {
    kademe += 1
    onda = asagiBol(cent, 10 ** (3 * kademe + 1))
  }
  const m = Math.abs(onda)
  const { binlik, ondalik } = AYRAC[dil]
  const kesir = m % 10
  return (onda < 0 ? '-' : '') + '$' + grupla(Math.floor(m / 10), binlik)
    + (kesir ? ondalik + kesir : '') + harfler[kademe]
}

/**
 * H2O birimi (M2 · `M2-MIMARI-NOTU.md` §3.5 · §9 D10): `H2O` bir `Item`
 * yığınıdır ve `UserItem.quantity` **centi-H2O** tutar (1 H2O = 100 centi).
 * Tek sabit burada; ekran 2 hane gösterir. `EconomyMutation`a sütun
 * açılmadı — H2O `items` ile geçer.
 */
export const H2O_UNIT_SCALE = 100

/**
 * H2O → centi. Centi TAMSAYIDIR: 0,01'in altı yuvarlanır (en yakın);
 * negatif ya da sonlu olmayan tutar hata (para uydurulmaz).
 */
export function h2odanCenti(h2o: number): number {
  if (!Number.isFinite(h2o) || h2o < 0) throw new RangeError(`invalid h2o amount: ${h2o}`)
  return Math.round(h2o * H2O_UNIT_SCALE)
}

export function centidenH2o(centi: number): number {
  return centi / H2O_UNIT_SCALE
}

/**
 * Oyun içi PARA BİRİMİ olan `Item` kodları (M2 · S2-e). Para birimi eşya
 * değildir: Item Terminal'e ilan edilmez, hediye edilmez, takas edilmez,
 * düşüş havuzunda çift açılmaz. CH bu kuralı GOLD için kod kod yazıyordu
 * (`createStoreItem` · gift · barter · trade pair · lfa drop); H2O aynı
 * roldedir ve aynı kapılardan geçer — tek liste, tek soru: `paraBirimiMi`.
 */
export const PARA_BIRIMI_ITEM_KODLARI = ['GOLD', 'H2O'] as const

export function paraBirimiMi(itemCode: string | null | undefined): boolean {
  return itemCode != null && (PARA_BIRIMI_ITEM_KODLARI as readonly string[]).includes(itemCode)
}

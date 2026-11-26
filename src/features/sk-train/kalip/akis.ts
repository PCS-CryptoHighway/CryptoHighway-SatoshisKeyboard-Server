/**
 * TRAIN · KALIP `akis` — P18 fark okuma (T095 · ALGI) · S-P18-0 ad (2026-11-07) · S-P18-2 kural (2026-11-08)
 * `P18-PLAN-2026-11-06.md` §3 «Sözleşme» · kart durum tablosu · «Kural» · «Hüküm gizliliği». Sefer = 1 tur (`0, 1, '-'`), tur hep
 * ACIK; kartlar `durumVerisi.kartlar[]`. Saf ölçü (`akisOlc` … `akisTembel`) C-P18 kline vektörüyle birebir (K4); kart durum
 * makinesi (`akisKartEkle` · `akisBekleyenIs` · `akisDenemeUygula` · `akisSec` · `akisTurSonu`) tablodaki geçişleri yazar.
 * Motor bağı `kalip.kayit.ts` › `akisEki` (ağ okuması orada).
 *
 * ⚠ SAF: ağ / DB / Redis / saat yok. Saat çağıran verir.
 */
import type { Mum } from '../../market/klines.service'
import { KLINE_ARALIK_MS } from '../../market/klines.schema'
import { wilderAtr } from '../atr'
import type { FarkMumu } from '../mum.service'
import { z } from 'zod'

import { TERMINAL_TUR_DURUMLARI, TrainHatasi, sayiSabiti, type CanliFiyat, type DersSabitleri, type KalipAdimi, type TrainKalibi, type TurGorunumu } from '../kalip.arayuz'

// ─── S-P18-2 · SAF ÖLÇÜ (P18-PLAN §3 «Kural» · pilot measureWin :494 · readOf :502 · lazy :747 · bandOf :752) ──────────
// Ders sabitleri tek kaynaktan (`p18.json`, C-P18; plan K6); uydurma sabit yok. Kline dizgileri yalnız ölçüde sayıya çevrilir
// (K3 kesin eşitlik kaynakta: S-P18-M okuyucusu dizgiyi korur).


export const AKIS_OKUMA_KODLARI = ['H', 'A', 'D', 'B'] as const
export type AkisOkumaKodu = (typeof AKIS_OKUMA_KODLARI)[number]

export interface AkisSabitleri {
  aralik: '15m'
  winMs: number
  iv1Ms: number
  atrN: number
  atrLook: number
  dFlat: number
  pFlat: number
  kararMs: number
  tur: number
  dueMs: number
  tryMax: number
  retryMs: number
  tryMs: number
  semboller: string[]
  okumalar: AkisOkumaKodu[]
  tembelSirasi: AkisOkumaKodu[]
  piyasaPenceresi: number
}

function akisTamsayi(s: DersSabitleri, ad: string, enAz: number): number {
  const v = sayiSabiti(s, ad)
  if (!Number.isInteger(v) || v < enAz) throw new RangeError(`akis: ${ad} ≥ ${enAz} tamsayı olmalı (${v})`)
  return v
}
function akisMetin(s: DersSabitleri, ad: string): string {
  const v = s[ad]
  if (!v || typeof v.deger !== 'string' || !v.deger) throw new RangeError(`train: metin sabiti yok: ${ad}`)
  return v.deger
}
function okumaListesi(s: DersSabitleri, ad: string): AkisOkumaKodu[] {
  const l = akisMetin(s, ad).split(',')
  if (l.length !== AKIS_OKUMA_KODLARI.length || [...l].sort().join() !== [...AKIS_OKUMA_KODLARI].sort().join()) throw new RangeError(`akis: ${ad} dört okumanın sırası olmalı (${l.join()})`)
  return l as AkisOkumaKodu[]
}

/** Ders sabitlerini oku + denetle (eksik/bozuk → RangeError; plan §3 «Ders sabitleri»). */
export function akisSabitleri(s: DersSabitleri): AkisSabitleri {
  if (akisMetin(s, 'IV') !== '15m' || akisMetin(s, 'IV1') !== '1m') throw new RangeError('akis: IV 15m · IV1 1m olmalı')
  const winMs = akisTamsayi(s, 'WIN_MS', 1)
  if (winMs !== KLINE_ARALIK_MS['15m']) throw new RangeError(`akis: WIN_MS ≠ 15m (${winMs})`)
  const oran = (ad: string) => {
    const v = sayiSabiti(s, ad)
    if (!(v > 0 && v < 1)) throw new RangeError(`akis: ${ad} (0, 1) olmalı (${v})`)
    return v
  }
  const semboller = akisMetin(s, 'SYMS').split(',')
  if (!semboller.length || semboller.some((x) => !/^[A-Z0-9]{2,20}$/.test(x)) || new Set(semboller).size !== semboller.length) throw new RangeError('akis: SYMS bozuk')
  const atrN = akisTamsayi(s, 'ATR_N', 1)
  return {
    aralik: '15m', winMs, iv1Ms: KLINE_ARALIK_MS['1m'],
    atrN, atrLook: akisTamsayi(s, 'ATR_LOOK', atrN + 1),
    dFlat: oran('D_FLAT'), pFlat: oran('P_FLAT'),
    kararMs: akisTamsayi(s, 'CALL_S', 1) * 1000,
    tur: akisTamsayi(s, 'ROUND', 1),
    dueMs: akisTamsayi(s, 'DUE_MS', 0),
    tryMax: akisTamsayi(s, 'TRY_MAX', 1), retryMs: akisTamsayi(s, 'RETRY_MS', 1), tryMs: akisTamsayi(s, 'TRY_MS', 1),
    semboller,
    okumalar: okumaListesi(s, 'READS'),
    tembelSirasi: okumaListesi(s, 'TEMBEL_SIRASI'),
    piyasaPenceresi: akisTamsayi(s, 'PIYASA_PENCERESI', 1),
  }
}

const sayi = (x: string) => Number(x)
const mumaCevir = (m: FarkMumu, ivMs: number): Mum => ({ openTime: m.acilisMs, open: sayi(m.o), high: sayi(m.h), low: sayi(m.l), close: sayi(m.c), volume: sayi(m.hacim), closeTime: m.acilisMs + ivMs - 1 })

/**
 * W'nin aralık birimi (pilot `atrFor`): W'dan önceki `ATR_LOOK` kapanmış 15m mum, son mum W − WIN_MS, ardışık; Wilder ATR(ATR_N).
 * Eksik / delikli / sıfır → null (ATMAZ).
 */
export function akisAtr(c: Pick<AkisSabitleri, 'winMs' | 'atrN' | 'atrLook'>, mumlar15: readonly FarkMumu[], W: number): number | null {
  const k = mumlar15.filter((m) => m.acilisMs < W).slice(-c.atrLook)
  if (k.length < c.atrLook || k[k.length - 1]!.acilisMs !== W - c.winMs) return null
  for (let i = 1; i < k.length; i++) if (k[i]!.acilisMs - k[i - 1]!.acilisMs !== c.winMs) return null
  try {
    const atr = wilderAtr(k.map((m) => mumaCevir(m, c.winMs)), c.atrN)
    return atr && atr > 0 ? atr : null
  } catch {
    return null
  }
}

/** Okuma (pilot `readOf`): itiş = |dX| ≥ D_FLAT ? sign : 0 · fiyat = |pX| ≥ P_FLAT ? sign : 0; itiş 0 → B · aynı → H · fiyat 0 → A · aksi → D. */
export function akisOkuma(c: Pick<AkisSabitleri, 'dFlat' | 'pFlat'>, pX: number, dX: number): AkisOkumaKodu {
  const dd = Math.abs(dX) >= c.dFlat ? Math.sign(dX) : 0
  const pd = Math.abs(pX) >= c.pFlat ? Math.sign(pX) : 0
  if (!dd) return 'B'
  if (pd === dd) return 'H'
  if (!pd) return 'A'
  return 'D'
}

export interface AkisOlcusu {
  o: number; c: number; v: number; tb: number
  alinan: number; satilan: number
  dX: number; pX: number; atr: number
  okuma: AkisOkumaKodu
  /** W'nin 15 × 1m şeridi: dakika açılışı + pencere başından birikimli Σ(alınan_i − satılan_i). */
  seri: Array<{ dakikaMs: number; birikimli: number }>
}

/**
 * W'nin ölçüsü (pilot `measureWin`, kline kaynağıyla; plan §3 «Ölçü»). 15m mum W + 15 × 1m (W…W+14 dk, ardışık) + ATR.
 * **v = 0 → null** (pilot: işlem yoksa ölçü yok, kart bekler — d1 K3). 1m eksik/kayık ya da ATR null → null. ATMAZ.
 */
export function akisOlc(c: Pick<AkisSabitleri, 'winMs' | 'iv1Ms' | 'dFlat' | 'pFlat'>, W: number, mum15: FarkMumu | null, mumlar1: readonly FarkMumu[], atr: number | null): AkisOlcusu | null {
  const adet = c.winMs / c.iv1Ms
  if (!mum15 || mum15.acilisMs !== W || atr === null || !(atr > 0)) return null
  if (mumlar1.length !== adet || mumlar1.some((m, i) => m.acilisMs !== W + i * c.iv1Ms)) return null
  const v = sayi(mum15.hacim), tb = sayi(mum15.takerAlis)
  if (!(v > 0) || !(tb >= 0) || tb > v) return null
  const o = sayi(mum15.o), cl = sayi(mum15.c)
  const alinan = tb, satilan = v - tb
  const dX = (alinan - satilan) / (alinan + satilan) // vektör formülü (C-P18 `formul.olcu`), pilot d/(buy+sell) ile float-birebir
  const pX = (cl - o) / atr
  let birikimli = 0
  const seri = mumlar1.map((m) => {
    const a = sayi(m.takerAlis)
    birikimli += a - (sayi(m.hacim) - a) // alınan_i − satılan_i (vektör `formul.serit`, pilot buy − sell)
    return { dakikaMs: m.acilisMs, birikimli }
  })
  return { o, c: cl, v, tb, alinan, satilan, dX, pX, atr, okuma: akisOkuma(c, pX, dX), seri }
}

/**
 * Piyasa tablosunun hükmü (yalnız 15m mum + ATR; şerit istemez): `akisOlc`un okuma · dX · pX'iyle aynı formül. Pencerenin 15m
 * `v`/`tb`'si 1m kovalarının toplamına birebir eşit (K3, 1520/1520). `v = 0` / bozuk mum / ATR yok → null (KESİK).
 */
export function akisPencereHukmu(c: Pick<AkisSabitleri, 'dFlat' | 'pFlat'>, mum15: FarkMumu, atr: number | null): { okuma: AkisOkumaKodu; dX: number; pX: number } | null {
  if (atr === null || !(atr > 0)) return null
  const v = sayi(mum15.hacim), tb = sayi(mum15.takerAlis)
  if (!(v > 0) || !(tb >= 0) || tb > v) return null
  const alinan = tb, satilan = v - tb
  const dX = (alinan - satilan) / (alinan + satilan) // `akisOlc` ile aynı vektör formülü (float-birebir)
  const pX = (sayi(mum15.c) - sayi(mum15.o)) / atr
  return { okuma: akisOkuma(c, pX, dX), dX, pX }
}

/** Kilitten ÖNCE çizilen bantlar (pilot `bandOf`): fiyat o ± P_FLAT·ATR · fark ± D_FLAT·v (girdiler açık, d1 K4). */
export function akisBant(c: Pick<AkisSabitleri, 'dFlat' | 'pFlat'>, o: Pick<AkisOlcusu, 'o' | 'atr' | 'v'>) {
  return { fiyatAlt: o.o - c.pFlat * o.atr, fiyatUst: o.o + c.pFlat * o.atr, farkAlt: -c.dFlat * o.v, farkUst: c.dFlat * o.v }
}

/**
 * Kart açılışında W (d1 E2; sunucu saatinden): F = oluşan pencere; `simdi − F ≤ DUE_MS` ise yeni kapanan pencere (F − WIN),
 * değilse oluşan (F). İstemci W yollayamaz.
 */
export function akisAcilisPenceresi(c: Pick<AkisSabitleri, 'winMs' | 'dueMs'>, simdiMs: number): { W: number; kapandi: boolean } {
  const F = Math.floor(simdiMs / c.winMs) * c.winMs
  return simdiMs - F <= c.dueMs ? { W: F - c.winMs, kapandi: true } : { W: F, kapandi: false }
}

/**
 * Hüküm gizliliği (d1 E2 + K4): W'nin hükmü (okuma · dX · pX · İSABET) yalnız kapanış + DUE_MS geçmişse VE bu seferde W'nin
 * etkin kartı (PENCERE · KAYIT · CAGRI) yoksa açılır — üç sembolde birden (sembolden bağımsız).
 */
/**
 * X132 (KARAR 61; pilot kare 4 `renderK4` «PAY / SHARE»): piyasa tablosunda her okumanın PAYI (0–1 oran, P16 `piyasaPayi` emsali) =
 * okuma ÷ hükümlü pencere — KESİK paydada değil, payı yok (pilot «—»); hükümlü pencere yoksa hepsi null. Yüzde biçimi ve yuvarlama
 * istemcinin (pilot `pcS(…, 0)`). Girdi önizlemenin (gizlilik süzgecinden geçmiş) satırlarıdır: tablo ile pay aynı satırlardan.
 */
export function akisPiyasaPayi(satirlar: ReadonlyArray<{ okuma: AkisOkumaKodu } | { kesik: true }>): Record<AkisOkumaKodu, number | null> {
  const n = { H: 0, A: 0, D: 0, B: 0 }
  for (const x of satirlar) if ('okuma' in x) n[x.okuma] += 1
  const tam = n.H + n.A + n.D + n.B
  return Object.fromEntries(AKIS_OKUMA_KODLARI.map((k) => [k, tam > 0 ? n[k] / tam : null])) as Record<AkisOkumaKodu, number | null>
}

export function akisHukumAcikMi(c: Pick<AkisSabitleri, 'winMs' | 'dueMs'>, W: number, simdiMs: number, etkinKartPencereleri: ReadonlySet<number>): boolean {
  return simdiMs >= W + c.winMs + c.dueMs && !etkinKartPencereleri.has(W)
}

/**
 * Tembel seçim (pilot `lazy`): sayılan kartlarda en sık ölçülen okuma, eşitlikte `TEMBEL_SIRASI` önce gelen; isabeti = o okumanın
 * sayısı. Sayılan yoksa null. `kazandi = isabet > tembel.isabet` (katı).
 */
export function akisTembel(c: Pick<AkisSabitleri, 'tembelSirasi'>, sayilanOkumalar: readonly AkisOkumaKodu[]): { okuma: AkisOkumaKodu; isabet: number } | null {
  if (!sayilanOkumalar.length) return null
  const n = Object.fromEntries(c.tembelSirasi.map((p) => [p, sayilanOkumalar.filter((x) => x === p).length])) as Record<AkisOkumaKodu, number>
  const p = c.tembelSirasi.reduce((a, b) => (n[b] > n[a] ? b : a), c.tembelSirasi[0]!)
  return { okuma: p, isabet: n[p] }
}

// ─── S-P18-2 · KART DURUM MAKİNESİ (P18-PLAN §3 «Kart durum tablosu» · «Kural» · d1 E1/E2) ──────────────────────────────────
// Motor tur durumu hep `ACIK`; kart geçişlerini yalnız kalıp yazar (tablodaki kanca). Etkin: PENCERE · KAYIT · CAGRI; terminal:
// KILITLI · SECILMEDI · VOID. Terminal kart bir daha okunmaz (X51 N3: VOID'li delikli pencere yeniden denenmez) ve W'yi kapatır.

export type AkisKartDurumu = 'PENCERE' | 'KAYIT' | 'CAGRI' | 'KILITLI' | 'SECILMEDI' | 'VOID'
export type AkisVoidNedeni = 'nodata' | 'offline'
const ETKIN_KART = new Set<AkisKartDurumu>(['PENCERE', 'KAYIT', 'CAGRI'])

export interface AkisKarti {
  /** Açılış sırası (1…); tur kilidi altında `önceki kart sayısı + 1`. */
  n: number
  sym: string
  /** Pencere açılışı (sunucu saatinden, `akisAcilisPenceresi`). */
  W: number
  acilisMs: number
  durum: AkisKartDurumu
  /** Ölçü (kapanış sonrası `bekleyenleriDene` yazar); hüküm yalnız kilitten sonra istemciye. */
  ol: AkisOlcusu | null
  /** Yalnız CAGRI'da: ölçünün yazıldığı adımın son taze canlı anı + CALL_S. */
  sonKararMs: number | null
  /** Kayıt denemeleri (pilot «deneme n / 10»); tavan TRY_MAX ∧ ilk denemeden TRY_MS. */
  deneme: number
  ilkDenemeMs: number | null
  sonDenemeMs: number | null
  secim: AkisOkumaKodu | null
  kilitMs: number | null
  isabet: boolean | null
  voidNeden: AkisVoidNedeni | null
  bitisMs: number | null
  /** = durum ∈ {PENCERE, KAYIT, CAGRI}; motorun `bekleyenSuzgeci` tek jsonb deseniyle süzsün diye yazılır (`damgala`). */
  etkin: boolean
  /** İstemcinin tekrar anahtarları (`Idempotency-Key`): aynı anahtarla gelen kart / seçim no-op (ağ tekrarı 409 değil). */
  anahtar: string | null
  secimAnahtari: string | null
}
export interface AkisTurDurumu {
  kartlar: AkisKarti[]
}

export const akisEtkinMi = (k: Pick<AkisKarti, 'durum'>) => ETKIN_KART.has(k.durum)
export const akisEtkinKart = (d: AkisTurDurumu): AkisKarti | null => d.kartlar.find(akisEtkinMi) ?? null
/** Sayılan kart = KİLİTLİ (okuma seçili, kilit içi an < sonKararMs); SEÇİLMEDİ ve VOID yer tutmaz. Sıra `n`. */
export const akisSayilanlar = (kartlar: readonly AkisKarti[]) => kartlar.filter((k) => k.durum === 'KILITLI').sort((a, b) => a.n - b.n)

const kartKopyasi = (k: AkisKarti): AkisKarti => ({ ...k, ol: k.ol && { ...k.ol, seri: k.ol.seri.map((x) => ({ ...x })) } })
/** `etkin` alanını durumdan yeniden yazar (her geçişin çıkışında). */
const damgala = (k: AkisKarti): AkisKarti => ({ ...k, etkin: ETKIN_KART.has(k.durum) })
const durumKopyasi = (d: AkisTurDurumu): AkisTurDurumu => ({ kartlar: d.kartlar.map(kartKopyasi) })

/**
 * Kart açma kapısı (plan §3 «Pencere ve açılış», pilot `busy` H:530): sembol listede değil 400 · etkin kart var 409 `KART_ACIK` ·
 * aynı W'de kart var (başka sembolle de; VOID / SEÇİLMEDİ biten de) 409 `PENCERE_KULLANILDI`.
 */
export function akisKartKapisi(c: Pick<AkisSabitleri, 'semboller'>, kartlar: readonly AkisKarti[], sym: string, W: number): void {
  if (!c.semboller.includes(sym)) throw new TrainHatasi('INVALID_DECISION', 'Symbol is not in this lesson', { sym, semboller: c.semboller })
  const etkin = kartlar.find(akisEtkinMi)
  if (etkin) throw new TrainHatasi('KART_ACIK', 'A card is already open', { anahtar: 'train:p18.red.kartAcik', W: etkin.W, sym: etkin.sym })
  if (kartlar.some((k) => k.W === W)) throw new TrainHatasi('PENCERE_KULLANILDI', 'This window already has a card', { anahtar: 'train:p18.red.pencereKullanildi', W })
}

/** Yeni kart (kapıdan sonra): oluşan pencere → PENCERE; kapanış + DUE_MS içinde açılan → KAYIT (ölçü bekleniyor). */
export function akisKartEkle(c: Pick<AkisSabitleri, 'semboller'>, d: AkisTurDurumu, k: { sym: string; W: number; kapandi: boolean; simdiMs: number; anahtar?: string | null }): AkisTurDurumu {
  if (k.anahtar && d.kartlar.some((x) => x.anahtar === k.anahtar)) return d // aynı istek: no-op
  akisKartKapisi(c, d.kartlar, k.sym, k.W)
  const y = durumKopyasi(d)
  y.kartlar.push({
    n: d.kartlar.length + 1, sym: k.sym, W: k.W, acilisMs: k.simdiMs, durum: k.kapandi ? 'KAYIT' : 'PENCERE', ol: null, sonKararMs: null,
    deneme: 0, ilkDenemeMs: null, sonDenemeMs: null, secim: null, kilitMs: null, isabet: null, voidNeden: null, bitisMs: null, etkin: true,
    anahtar: k.anahtar ?? null, secimAnahtari: null,
  })
  return y
}

/**
 * Etkin kartın sıradaki işi (`bekleyenleriDene`; ikili `denemeZamani` eşi). `olc` = ağ gerekir (kline) · `canli` = ölçü yazılı,
 * çağrı canlı tazeliği bekliyor (ağ yok) · `sure` = çağrının son anı geçti (ağ yok) · null = zamanı gelmedi ya da terminal.
 * İlk deneme pencere kapanışı + `hazirGecikmeMs`ten (motorun `MUM_GECIKME_MS`i: kline ondan önce süzülür), sonrakiler RETRY_MS arayla.
 */
export function akisBekleyenIs(c: Pick<AkisSabitleri, 'winMs' | 'retryMs'>, k: AkisKarti, simdiMs: number, hazirGecikmeMs: number): 'olc' | 'canli' | 'sure' | null {
  const ilk = k.W + c.winMs + hazirGecikmeMs
  switch (k.durum) {
    case 'PENCERE':
      return simdiMs >= ilk ? 'olc' : null
    case 'KAYIT':
      if (k.sonDenemeMs === null ? simdiMs < ilk : simdiMs - k.sonDenemeMs < c.retryMs) return null
      return k.ol ? 'canli' : 'olc'
    case 'CAGRI':
      return simdiMs >= k.sonKararMs! ? 'sure' : null // #436: süre bittiği ms'de KAPALI (P03/P16 ile tek biçim)
    default:
      return null // terminal: bir daha okunmaz (N3)
  }
}

/**
 * Bir denemenin sonucunu karta uygular (tablo; girdi değişmez). PENCERE/KAYIT: deneme + 1; ölçü geldiyse yazılır; ölçü yazılı ∧
 * canlı taze → CAGRI (`sonKararMs` = canlı anı + CALL_S); değilse KAYIT; tavan (deneme ≥ TRY_MAX ∧ ilk denemeden ≥ TRY_MS) → VOID
 * (`nodata` ölçü yoksa, `offline` ölçü yazılı ama canlı hiç taze olmadıysa). CAGRI süresi doldu: canlı taze → SEÇİLMEDİ, bayat → VOID
 * `offline`. Sayılmış (KİLİTLİ) kart hiçbir yoldan VOID olmaz (KARAR 33): terminal karta uygulanırsa RangeError.
 */
export function akisDenemeUygula(
  c: Pick<AkisSabitleri, 'kararMs' | 'tryMax' | 'tryMs'>, k: AkisKarti, girdi: { olcu: AkisOlcusu | null; canli: CanliFiyat | null }, simdiMs: number,
): AkisKarti {
  if (!akisEtkinMi(k)) throw new RangeError(`akis: kart ${k.n} terminal (${k.durum})`)
  const y = kartKopyasi(k)
  if (k.durum === 'CAGRI') {
    if (simdiMs < k.sonKararMs!) throw new RangeError(`akis: kart ${k.n} çağrısı sürüyor`)
    return damgala(girdi.canli ? { ...y, durum: 'SECILMEDI', bitisMs: simdiMs } : { ...y, durum: 'VOID', voidNeden: 'offline', bitisMs: simdiMs })
  }
  y.durum = 'KAYIT'
  y.deneme += 1
  y.ilkDenemeMs ??= simdiMs
  y.sonDenemeMs = simdiMs
  if (!y.ol && girdi.olcu) y.ol = girdi.olcu
  if (y.ol && girdi.canli) return damgala({ ...y, durum: 'CAGRI', sonKararMs: girdi.canli.zamanMs + c.kararMs })
  if (y.deneme >= c.tryMax && simdiMs - y.ilkDenemeMs >= c.tryMs) return damgala({ ...y, durum: 'VOID', voidNeden: y.ol ? 'offline' : 'nodata', bitisMs: simdiMs })
  return damgala(y)
}

/**
 * Seçim (plan §3 «Seçim»): `READS` dışı 400 · CAGRI kartı yok 409 `WINDOW_CLOSED` · kilit içi an ≥ `sonKararMs` 409 `WINDOW_CLOSED`
 * (#436: süre bittiği ms'de KAPALI — P03 `cagri` / P16 `itki` ile tek biçim; an = sonKararMs − 1 kilitlenir). İsabet = seçim = ölçülen okuma.
 */
export function akisSec(c: Pick<AkisSabitleri, 'okumalar'>, d: AkisTurDurumu, okuma: string, simdiMs: number, anahtar: string | null = null): AkisTurDurumu {
  if (anahtar && d.kartlar.some((x) => x.secimAnahtari === anahtar)) return d // aynı istek: no-op
  if (!(c.okumalar as readonly string[]).includes(okuma)) throw new TrainHatasi('INVALID_DECISION', 'Reading is not in this lesson', { okuma, okumalar: c.okumalar })
  const i = d.kartlar.findIndex((k) => k.durum === 'CAGRI')
  if (i < 0) throw new TrainHatasi('WINDOW_CLOSED', 'No reading call is open', { durum: akisEtkinKart(d)?.durum ?? null })
  const k = d.kartlar[i]!
  if (simdiMs >= k.sonKararMs!) throw new TrainHatasi('WINDOW_CLOSED', 'Reading call closed', { sonKararMs: k.sonKararMs })
  const y = durumKopyasi(d)
  y.kartlar[i] = damgala({ ...y.kartlar[i]!, durum: 'KILITLI', secim: okuma as AkisOkumaKodu, kilitMs: simdiMs, isabet: okuma === k.ol!.okuma, bitisMs: simdiMs, secimAnahtari: anahtar })
  return y
}

/** Tur sonu (ikili `ikiliTurSonu` eşi): ROUND sayılan kart ∧ etkin kart yok → KAPANDI. */
export function akisTurSonu(c: Pick<AkisSabitleri, 'tur'>, d: AkisTurDurumu): 'KAPANDI' | null {
  return akisSayilanlar(d.kartlar).length >= c.tur && !akisEtkinKart(d) ? 'KAPANDI' : null
}

/** Seri günü (KARAR 32 · §6 madde 5): ROUND'uncu sayılan kartın kilit anı; yoksa null. */
export function akisTurKararAni(c: Pick<AkisSabitleri, 'tur'>, d: AkisTurDurumu): number | null {
  const s = akisSayilanlar(d.kartlar)
  return s.length >= c.tur ? s[c.tur - 1]!.kilitMs : null
}

/** Tur karnesi (`AkisKarnesiSemasi` gövdesi, cümlesiz): yalnız sayılan kartlardan; SEÇİLMEDİ / VOID ayrı sayılır. */
export function akisTurKarnesi(c: Pick<AkisSabitleri, 'tembelSirasi'>, kartlar: readonly AkisKarti[]) {
  const s = akisSayilanlar(kartlar)
  const isabet = s.filter((k) => k.isabet).length
  const tembel = akisTembel(c, s.map((k) => k.ol!.okuma))
  const say = <T,>(f: (o: AkisOkumaKodu) => T) => Object.fromEntries(AKIS_OKUMA_KODLARI.map((o) => [o, f(o)])) as Record<AkisOkumaKodu, T>
  const v = kartlar.filter((k) => k.durum === 'VOID')
  return {
    sayilan: s.length,
    isabet,
    tembel,
    kazandi: tembel ? isabet > tembel.isabet : null,
    secim: say((o) => ({ n: s.filter((k) => k.secim === o).length, isabet: s.filter((k) => k.secim === o && k.isabet).length })),
    piyasa: say((o) => s.filter((k) => k.ol!.okuma === o).length),
    secilmedi: kartlar.filter((k) => k.durum === 'SECILMEDI').length,
    void: { n: v.length, nodata: v.filter((k) => k.voidNeden === 'nodata').length, offline: v.filter((k) => k.voidNeden === 'offline').length },
  }
}

/** Herkese açık ölçü (kilitten sonra): `AkisOlcuSemasi` alanları. */
const olcuGorunur = (o: AkisOlcusu) => ({ dX: o.dX, pX: o.pX, alinan: o.alinan, satilan: o.satilan, atr: o.atr, okuma: o.okuma })

/**
 * Görünür durum (`AkisGorunurDurumSemasi` gövdesi, `turYeri` hariç). Hüküm gizliliği (d1 E2 + K4): etkin kartta okuma · dX · pX
 * YOK (yalnız bant + şerit + deneme); `son` yalnız KİLİTLİ kartın ölçüsü; defterde okuma / seçim / isabet yalnız terminal kartta.
 */
export function akisGorunurDurum(c: Pick<AkisSabitleri, 'dFlat' | 'pFlat' | 'tryMax'>, d: AkisTurDurumu) {
  const e = akisEtkinKart(d)
  const s = akisSayilanlar(d.kartlar)
  const son = s[s.length - 1]
  return {
    etkinKart: e
      ? {
          sym: e.sym, W: e.W, durum: e.durum as 'PENCERE' | 'KAYIT' | 'CAGRI',
          sonKararMs: e.durum === 'CAGRI' ? e.sonKararMs : null,
          bant: e.ol ? akisBant(c, e.ol) : null,
          seri: e.ol ? e.ol.seri.map((x) => ({ dakikaMs: x.dakikaMs, birikimli: x.birikimli })) : [],
          deneme: e.durum === 'KAYIT' ? { n: e.deneme, tavan: c.tryMax } : null,
        }
      : null,
    son: son ? { W: son.W, sym: son.sym, secim: son.secim!, ol: olcuGorunur(son.ol!), isabet: son.isabet! } : null,
    kartlar: [...d.kartlar].sort((a, b) => a.n - b.n).map((k) => {
      const t = !akisEtkinMi(k)
      return { W: k.W, sym: k.sym, durum: k.durum, okuma: t && k.ol ? k.ol.okuma : null, secim: t ? k.secim : null, isabet: t ? k.isabet : null, voidNeden: k.voidNeden }
    }),
  }
}

// ─── Kalıp nesnesi (motor bağı `kalip.kayit.ts` › P18 bölümü) ──────────────────────────────────────────────────────────────

const msSemasi = z.number().int().nonnegative()
/**
 * İç karar (sunucu kurar; istemci gövdesi `AkisKarariSemasi` katı, W gönderemez). `kart`: W ve `kapandi` sunucu saatinden
 * (`akisAcilisPenceresi`), `simdiMs` açılış anı. `sec`: kilit anı motorun `simdiMs`i (kilit içinde).
 */
export const AkisIcKarariSemasi = z.discriminatedUnion('islem', [
  z.object({ islem: z.literal('kart'), sym: z.string().regex(/^[A-Z0-9]{2,20}$/), W: msSemasi, kapandi: z.boolean(), simdiMs: msSemasi, anahtar: z.string().min(1).nullable() }).strict(),
  z.object({ islem: z.literal('sec'), okuma: z.enum(AKIS_OKUMA_KODLARI), anahtar: z.string().min(1).nullable() }).strict(),
])
export type AkisIcKarari = z.infer<typeof AkisIcKarariSemasi>

/** Durumdan adım: tur sonu tutarsa KAPANDI (net 0, dolum yok; sonuç = karne + kart kayıtları), değilse aynı durum. */
export function akisAdimi(c: AkisSabitleri, durum: TurGorunumu<unknown, AkisTurDurumu>['durum'], d: AkisTurDurumu): KalipAdimi<AkisTurDurumu> {
  if (akisTurSonu(c, d)) return { durum: 'KAPANDI', dolumlar: [], durumVerisi: d, netP1x: 0, sonuc: { ...akisTurKarnesi(c, d.kartlar), kartKayitlari: d.kartlar } }
  return { durum, dolumlar: [], durumVerisi: d }
}

/** Bekleyen işin adımı: `i`'nci kartın denemesi (ağ okuması çağıranda). Kart değişmezse null. */
export function akisDenemeAdimi(
  c: AkisSabitleri, tur: Pick<TurGorunumu<unknown, AkisTurDurumu>, 'durum' | 'durumVerisi'>, i: number,
  girdi: { olcu: AkisOlcusu | null; canli: CanliFiyat | null }, simdiMs: number,
): KalipAdimi<AkisTurDurumu> {
  const d = durumKopyasi(tur.durumVerisi)
  d.kartlar[i] = akisDenemeUygula(c, d.kartlar[i]!, girdi, simdiMs)
  return akisAdimi(c, tur.durum, d)
}

const akisKarari = (karar: unknown): AkisIcKarari => {
  const r = AkisIcKarariSemasi.safeParse(karar)
  if (!r.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid card decision', { sorunlar: r.error.issues.map((i) => i.path.join('.')) })
  return r.data
}

export const akisKalibi: TrainKalibi<AkisIcKarari, AkisTurDurumu> = {
  id: 'akis',
  canliFiyatGerekir: false,
  dogrula: (_s, karar) => akisKarari(karar),
  /** İlk kart turu açar (sefer = 1 tur). Tur sembolü bilgi amaçlı (ilk kartın); aralık '-': mum hattı işlemez. */
  ac(sabitler, karar) {
    const k = akisKarari(karar)
    if (k.islem !== 'kart') throw new TrainHatasi('INVALID_DECISION', 'Open a card first')
    const d = akisKartEkle(akisSabitleri(sabitler), { kartlar: [] }, k)
    return { durum: 'ACIK', sembol: k.sym, aralik: '-', dolumlar: [], durumVerisi: d }
  },
  kararVer(sabitler, tur, karar, _canli, simdiMs) {
    const c = akisSabitleri(sabitler)
    const k = akisKarari(karar)
    const d = k.islem === 'kart' ? akisKartEkle(c, tur.durumVerisi, k) : akisSec(c, tur.durumVerisi, k.okuma, simdiMs, k.anahtar)
    return akisAdimi(c, tur.durum, d)
  },
  /** Aralık '-': mum hattı bu turu işlemez; çağrılırsa durum aynen. */
  ilerlet: (_s, tur) => ({ durum: tur.durum, dolumlar: [], durumVerisi: tur.durumVerisi }),
  /** Sefer = 1 tur (ikili emsali): tur terminal olunca sefer BITTI. */
  seferTamamMi: (turlar) => turlar.length > 0 && turlar.every((t) => TERMINAL_TUR_DURUMLARI.has(t.durum)),
}

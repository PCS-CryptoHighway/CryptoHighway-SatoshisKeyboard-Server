/**
 * TRAIN · KALIP `cagri` — P03 · T014 "Kırılım anı" (TS-2c, 2026-10-02)
 * TRAIN-MIMARI-NOTU §3.3 · §3.6 (tablo satırı: 15m, 20 mum aralık, 5 mum puan,
 * 60 sn karar; oyuncu yoksa süresi dolar → SAYILMAZ) · §3.9 · DERSLER KARAR 3,
 * 6, 7(a), 9(a)(b), 10 (ders içeriği DEĞİŞMEZ).
 *
 * Kural birebir pilottan (`icerik/pilotlar/P03-T014-kirilim.html`, salt okur):
 *   recalc   :435  → `cagriAraligi`   son N kapanmış mumun en yükseği / en düşüğü
 *                                      + aynı N mumun hacim ortalaması
 *   check    :486  → `kirilimAdimi`   yalnız İÇERİDEN DIŞARIYA geçiş çağrı doğurur;
 *                                      ilk gözlem silahlandırır (dışarıdaysa çağrı yok)
 *   openCall :496  → `ac`             seviye = yukarıda üst, aşağıda alt; son karar =
 *                                      min(açılış + CALL_S, kırılım mumunun kapanışı)
 *   choose   :504  → `kararVer`       HEMEN GİR = o anki canlı fiyattan giriş; BEKLE; GEÇ
 *   setInterval :845 → `ilerlet`      süresi seçimsiz dolan çağrı = SEÇİLMEDİ (KARAR 9b)
 *   evaluate :443  → `ilerlet`        doğrulama = kırılım mumu seviyenin ötesinde kapanır
 *                                      VE hacmi > ortalama (BEKLE o kapanıştan girer);
 *                                      M. sonraki kapanış seviyenin ötesinde → TUTTU;
 *                                      kırılım mumu yoksa (:446) → VOID "gap"
 *   fill     :458  → `pilotDolumu`    SIZE girişte; her dolum ×FEE (giriş ve çıkış ayrı)
 *   cfFill   :467  → karşı olgu       "almadığın yol": kırılım anı girişi, aynı ücret
 *   beP      :609  → başa baş %       gösterim (istemci hesap yapmaz, §3.11)
 *   counted/roundInfo :425/:589 → `cagriAcilabilirMi` + motorun `hedefTur`u: tur =
 *                                      ROUND SEÇİMLİ çağrı; SEÇİLMEDİ tura sayılmaz
 *
 * Durum makinesi (TS-0 `BellekTurMotoru` ile): sunucu kırılımda turu BEKLIYOR açar
 * (`oyuncuKarari=false`, `cagriAc`) → oyuncu karar verirse ACIK (`oyuncuKarari=true`)
 * → M mum sonra KAPANDI (sefer `bitenTur` +1). Karar yoksa tur BEKLIYOR kalır,
 * yine puanlanır (pilot defteri gri satır + "girseydin" hesabı) ve
 * KACIRILDI_GECERLI ile biter: bakiye, `bitenTur`, seri, ödül YOK (KARAR 9b;
 * `bitenDeneyimMi` = oyuncuKarari ∧ KAPANDI).
 *
 * P1X (1 P1X = 1 cent): dolum ücreti `dolumUcretiP1x` (terminal yuvarlaması);
 * brüt = işaretli en yakın cent (`sk-terminal/p1x.ts` › `istemciDolari` ile aynı
 * `Math.round`); net = brüt − giriş ücreti − çıkış ücreti (defterdeki satırlar
 * toplanınca aynı sayı). Pilotun $ hesabı aynen tutulur, P1X'e yalnız yuvarlanır.
 *
 * ATR: P03 ATR KULLANMAZ (pilotta `CK.atr` çağrısı yok) → KARAR 34 farkı burada 0.
 *
 * ⚠ SAF: DB/Redis/saat yok (saat `simdiMs`/`canli.zamanMs` ile gelir).
 */
import { z } from 'zod'

import type { Mum } from '../../market/klines.service'
import { KLINE_ARALIK_MS } from '../../market/klines.schema'
import {
  TERMINAL_TUR_DURUMLARI,
  TrainHatasi,
  canliTazeMi,
  dolumUcretiP1x,
  sayiSabiti,
  type BellekTurMotoru,
  type CanliFiyat,
  type DersSabitleri,
  type KalipAdimi,
  type KalipDolumu,
  type TrainKalibi,
  type TrainTurDurumu,
  type TurGorunumu,
} from '../kalip.arayuz'
import { KararGovdesiSemasi, P03_IZLEME_HALLERI } from '../train.schema'
import { gecerliTurYeri, turTamamMi, yerleriCoz, type TurYeri } from '../tur.atama'

// ─── Ders sabitleri (pilot :395 · :402-403 · :399; kaynak izi `kaynak-izi/kayit.json`) ──

/**
 * Pilotun sabitleri AYNEN (KARAR 10). Ders JSON'u (`dersler/p03.json`, TS-3)
 * bunları taşır; kalıp yalnız gelen `sabitler`i okur. `STALE_MS` (20 sn) yok:
 * sunucuda tazelik tek kaynaktan gelir (`strike.fiyat.ts` › `TAZE_MS`, motor).
 */
export const P03_SABITLERI = {
  /** %0,1 her dolumda — KARAR 3. */
  FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' },
  /** 15 dk mum — KARAR 7(a). */
  IV: { deger: '15m', kaynakIzi: 'MAVJMJWV' },
  /** Aralık = son 20 kapanmış mum (hacim ortalaması da aynı 20) — KARAR 7(a). */
  N: { deger: 20, kaynakIzi: 'EP1Q1DVS' },
  /** Puan = kırılım mumundan sonraki 5. kapanış — KARAR 7(a). */
  M: { deger: 5, kaynakIzi: 'EP1Q1DVS' },
  /** Karar süresi 60 sn — KARAR 9(a). */
  CALL_S: { deger: 60, kaynakIzi: 'SZ47FC7Q' },
  /** Tur = 5 SEÇİMLİ çağrı; SEÇİLMEDİ sayılmaz — KARAR 9(b). */
  ROUND: { deger: 5, kaynakIzi: 'SZ47FC7Q' },
  /** İşlem büyüklüğü VIRTUAL $1.000 (pilot ayarı, karar satırı yok). */
  SIZE: { deger: 1000, kaynakIzi: 'BK69CW0G' },
  /** Semboller (Binance spot, TRADING). */
  SYMS: { deger: 'BTCUSDT,ETHUSDT,SOLUSDT', kaynakIzi: 'FKFSJ7D8' },
} as const satisfies DersSabitleri

/** Kırılım ve BEKLE doğrulama tanımının kaynak izi (kural; sayısal sabit değil). */
export const CAGRI_KURAL_IZI = 'EKEHBYKZ'

export interface CagriSabitleri {
  fee: number
  aralik: keyof typeof KLINE_ARALIK_MS
  ivMs: number
  n: number
  m: number
  kararMs: number
  tur: number
  size: number
  semboller: readonly string[]
}

function tamsayi(sabitler: DersSabitleri, ad: string, enAz: number): number {
  const v = sayiSabiti(sabitler, ad)
  if (!Number.isInteger(v) || v < enAz) throw new RangeError(`cagri: ${ad} ≥ ${enAz} tamsayı olmalı (${v})`)
  return v
}

function metin(sabitler: DersSabitleri, ad: string): string {
  const s = sabitler[ad]
  if (!s || typeof s.deger !== 'string' || s.deger.length === 0) throw new RangeError(`train: metin sabiti yok: ${ad}`)
  return s.deger
}

/** Ders sabitlerini oku + denetle (yoksa ya da bozuksa hata; sabit uydurulmaz). */
export function cagriSabitleri(sabitler: DersSabitleri): CagriSabitleri {
  const aralik = metin(sabitler, 'IV')
  if (!(aralik in KLINE_ARALIK_MS)) throw new RangeError(`cagri: IV geçersiz (${aralik})`)
  const fee = sayiSabiti(sabitler, 'FEE')
  if (!(fee >= 0 && fee < 1)) throw new RangeError(`cagri: FEE [0,1) olmalı (${fee})`)
  const size = sayiSabiti(sabitler, 'SIZE')
  if (!(size > 0)) throw new RangeError(`cagri: SIZE > 0 olmalı (${size})`)
  const semboller = metin(sabitler, 'SYMS').split(',')
  if (semboller.some((s) => !/^[A-Z0-9]{2,20}$/.test(s))) throw new RangeError('cagri: SYMS bozuk')
  return {
    fee,
    aralik: aralik as keyof typeof KLINE_ARALIK_MS,
    ivMs: KLINE_ARALIK_MS[aralik as keyof typeof KLINE_ARALIK_MS],
    n: tamsayi(sabitler, 'N', 1),
    m: tamsayi(sabitler, 'M', 1),
    kararMs: tamsayi(sabitler, 'CALL_S', 1) * 1000,
    tur: tamsayi(sabitler, 'ROUND', 1),
    size,
    semboller,
  }
}

/** Seferin hedef turu = ROUND seçimli çağrı (motor `hedefTur`). */
export function cagriSeferHedefi(sabitler: DersSabitleri): number {
  return cagriSabitleri(sabitler).tur
}

// ─── Aralık + kırılım dedektörü (pilot recalc :435 · check :486) ────────────

export interface CagriAraligi {
  ust: number
  alt: number
  ortHacim: number
  /** Aralığın son (en yeni) kapanmış mumunun açılışı. */
  sonMumMs: number
}

/** Son N kapanmış mum → aralık. N'den az mum varsa null (pilot `ready=false`). */
export function cagriAraligi(sabitler: DersSabitleri, kapanmisMumlar: readonly Mum[]): CagriAraligi | null {
  const { n } = cagriSabitleri(sabitler)
  const r = kapanmisMumlar.slice(-n)
  if (r.length < n) return null
  return {
    ust: Math.max(...r.map((c) => c.high)),
    alt: Math.min(...r.map((c) => c.low)),
    ortHacim: r.reduce((a, c) => a + c.volume, 0) / n,
    sonMumMs: r[r.length - 1]!.openTime,
  }
}

/**
 * Aralık şimdiki mumun hemen öncesinde mi bitiyor? Değilse (son kapanmış mum
 * henüz alınmadı) kırılım DEĞERLENDİRİLMEZ: pilotta aralık kapanış mesajıyla
 * anında tazelenir; sunucu mumu sınırdan birkaç sn sonra alır (§3.6).
 */
export function aralikTazeMi(sabitler: DersSabitleri, aralik: CagriAraligi, simdiMs: number): boolean {
  const { ivMs } = cagriSabitleri(sabitler)
  return Math.floor(simdiMs / ivMs) * ivMs === aralik.sonMumMs + ivMs
}

/** Pilot `m.armed` / `m.outside` (sembol başına; yeniden bağlanınca sıfırlanır). */
export interface KirilimIzleyici {
  silahli: boolean
  disarida: boolean
}
export const YENI_IZLEYICI: KirilimIzleyici = Object.freeze({ silahli: false, disarida: false })

export type CagriYonu = 1 | -1

/**
 * Bir canlı fiyat gözlemi. `yon` doluysa fiyat aralığın İÇİNDEN dışarı çıktı
 * (kırılım). Pilotta dışarıda kalma bayrağı çağrı açılamasa da (başka çağrı
 * açık / sembol meşgul) güncellenir — çağıran yalnız açıp açmamaya karar verir.
 */
export function kirilimAdimi(iz: KirilimIzleyici, aralik: CagriAraligi, fiyat: number): { iz: KirilimIzleyici; yon: CagriYonu | null } {
  const out = fiyat > aralik.ust ? 1 : fiyat < aralik.alt ? -1 : 0
  if (!iz.silahli) return { iz: { silahli: true, disarida: out !== 0 }, yon: null }
  if (out === 0) return { iz: { silahli: true, disarida: false }, yon: null }
  if (iz.disarida) return { iz, yon: null }
  return { iz: { silahli: true, disarida: true }, yon: out }
}

// ─── Kalıp tipleri ──────────────────────────────────────────────────────────

const yonSemasi = z.union([z.literal(1), z.literal(-1)])
const pozitif = z.number().finite().positive()

/** Tur açılışı (YALNIZ sunucunun kırılım dedektörü üretir — `cagriAc`). */
export const CagriAcilisSemasi = z
  .object({
    sembol: z.string().regex(/^[A-Z0-9]{2,20}$/),
    yon: yonSemasi,
    /** Kırılımın olduğu (oluşan) mumun açılışı. */
    kirilimMumMs: z.number().int().nonnegative(),
    /** Aralığın son kapanmış mumu (= kırılım mumundan bir önceki). */
    aralikSonMumMs: z.number().int().nonnegative(),
    ust: pozitif,
    alt: pozitif,
    seviye: pozitif,
    ortHacim: z.number().finite().nonnegative(),
  })
  .strict()
export type CagriAcilisi = z.infer<typeof CagriAcilisSemasi>

/** POST /tur/:id/karar gövdesindeki `karar` (pilot: enter · wait · pass). */
export const CAGRI_SECIMLERI = ['GIR', 'BEKLE', 'GEC'] as const
export type CagriSecimi = (typeof CAGRI_SECIMLERI)[number]
/** YOK = süre seçimsiz doldu (pilot `none`, "SEÇİLMEDİ"). */
export type CagriSonSecimi = CagriSecimi | 'YOK'
export const CagriKarariSemasi = z.object({ secim: z.enum(CAGRI_SECIMLERI) }).strict()

export interface CagriDurumu {
  /** Çağrının açıldığı an (pilot `e.t`) = kırılımı gösteren canlı fiyat örneği. */
  acildiMs: number
  /** Son karar anı (hariç): min(açılış + CALL_S, kırılım mumu kapanışı). */
  sonKararMs: number
  /** Kırılım anındaki canlı fiyat (pilot `e.px`). */
  kirilimFiyati: number
  secim: CagriSonSecimi | null
  secimMs: number | null
  /** Giriş fiyatı (HEMEN GİR: canlı; BEKLE: doğrulanırsa kırılım mumu kapanışı). */
  giris: number | null
  /** Giriş adedi = SIZE / giriş. */
  adet: number | null
  kirilimKapanisi: number | null
  kirilimHacmi: number | null
  dogrulandi: boolean | null
  /** Kırılım mumundan sonra işlenen kapanmış mum sayısı (pilot `e.after`). */
  sonraki: number
  /**
   * Blok 517 A3: karar anında motorun verdiği yer (sefer = tek tur → `turNo` 1,
   * `yer` 1…ROUND). Bir kez yazılır; sonradan VOID olsa da yerinde kalır.
   * Yok = karar verilmemiş ya da A3 öncesi kayıt.
   */
  turYeri?: TurYeri | null
}

/** Pilot `counted` (:436): seçim var ve SEÇİLMEDİ değil (GEÇ de sayılır). */
export function cagriSayildiMi(dv: CagriDurumu): boolean {
  return dv.secim !== null && dv.secim !== 'YOK'
}

// ─── Pilot hesabı (fill :458 · beP :609) ────────────────────────────────────

export interface PilotDolumu {
  gross: number | null
  feeIn: number
  feeOut: number | null
  fee: number
  net: number | null
}

/** Pilotun `fill`i AYNEN ($): giriş dolumu SIZE, çıkış SIZE × çıkış/giriş, her dolum × FEE. */
export function pilotDolumu(c: CagriSabitleri, giris: number | null, cikis: number | null, yon: CagriYonu): PilotDolumu | null {
  if (giris == null) return null
  const feeIn = c.size * c.fee
  if (cikis == null) return { gross: null, feeIn, feeOut: null, fee: feeIn, net: null }
  const gross = ((cikis - giris) / giris) * yon * c.size
  const feeOut = c.size * (cikis / giris) * c.fee
  return { gross, feeIn, feeOut, fee: feeIn + feeOut, net: gross - feeIn - feeOut }
}

/** Başa baş için gereken hareket, % (pilot `beP`; gösterim). */
export function basaBasYuzdesi(c: CagriSabitleri, yon: CagriYonu): number {
  return (yon > 0 ? (2 * c.fee) / (1 - c.fee) : (2 * c.fee) / (1 + c.fee)) * 100
}

/**
 * İşaretli $ → P1X, en yakın cent (`istemciDolari` ile aynı `Math.round`).
 * −0 → 0: SHORT'ta giriş = çıkış brütü `-0` doğuruyordu (v07 karşı olgusu, ölçüldü).
 */
export function isaretliP1x(usd: number): number {
  if (!Number.isFinite(usd)) throw new RangeError(`cagri: sonlu olmayan tutar ${usd}`)
  const p = Math.round(usd * 100)
  return p === 0 ? 0 : p
}

// ─── Kalıp ──────────────────────────────────────────────────────────────────

const yonDolumu = (yon: CagriYonu, giris: boolean): 'BUY' | 'SELL' => ((yon > 0) === giris ? 'BUY' : 'SELL')

function dolum(c: CagriSabitleri, zamanMs: number, fiyat: number, adet: number, yon: 'BUY' | 'SELL', kaynak: string): KalipDolumu {
  return { zamanMs, fiyat, adet, yon, ucretP1x: dolumUcretiP1x(fiyat, adet, c.fee), kaynak }
}

function karariAc(sabitler: DersSabitleri, ham: unknown): CagriAcilisi {
  const c = cagriSabitleri(sabitler)
  const p = CagriAcilisSemasi.safeParse(ham)
  if (!p.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid call opening', { sorunlar: p.error.issues.length })
  const k = p.data
  const hata = (neden: string) => new TrainHatasi('INVALID_DECISION', 'Invalid call opening', { neden })
  if (!c.semboller.includes(k.sembol)) throw hata('sembol')
  if (!(k.ust >= k.alt)) throw hata('aralik')
  if (k.seviye !== (k.yon > 0 ? k.ust : k.alt)) throw hata('seviye')
  if (k.kirilimMumMs % c.ivMs !== 0 || k.aralikSonMumMs + c.ivMs !== k.kirilimMumMs) throw hata('mum')
  return k
}

/** Kalıp (TS-0 `TrainKalibi`). Açılışı yalnız sunucu yapar (`cagriAc`); oyuncu `kararVer` ile seçer. */
export const cagriKalibi: TrainKalibi<CagriAcilisi, CagriDurumu> = {
  id: 'cagri',
  canliFiyatGerekir: true,

  dogrula: karariAc,

  ac(sabitler, karar, canli) {
    const c = cagriSabitleri(sabitler)
    if (!canli) throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale')
    if (canli.sembol !== karar.sembol) throw new TrainHatasi('INVALID_DECISION', 'Invalid call opening', { neden: 'canli-sembol' })
    if (Math.floor(canli.zamanMs / c.ivMs) * c.ivMs !== karar.kirilimMumMs) {
      throw new TrainHatasi('INVALID_DECISION', 'Invalid call opening', { neden: 'canli-mum' })
    }
    const out = canli.fiyat > karar.ust ? 1 : canli.fiyat < karar.alt ? -1 : 0
    if (out !== karar.yon) throw new TrainHatasi('INVALID_DECISION', 'Price has not broken the range', { neden: 'kirilim-yok' })
    const durumVerisi: CagriDurumu = {
      acildiMs: canli.zamanMs,
      sonKararMs: Math.min(canli.zamanMs + c.kararMs, karar.kirilimMumMs + c.ivMs),
      kirilimFiyati: canli.fiyat,
      secim: null,
      secimMs: null,
      giris: null,
      adet: null,
      kirilimKapanisi: null,
      kirilimHacmi: null,
      dogrulandi: null,
      sonraki: 0,
    }
    return { durum: 'BEKLIYOR', sembol: karar.sembol, aralik: c.aralik, dolumlar: [], durumVerisi }
  },

  kararVer(sabitler, tur, ham, canli, simdiMs) {
    const c = cagriSabitleri(sabitler)
    const p = CagriKarariSemasi.safeParse(ham)
    if (!p.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid decision')
    const dv = tur.durumVerisi
    if (tur.durum !== 'BEKLIYOR' || dv.secim !== null) throw new TrainHatasi('WINDOW_CLOSED', 'Call is already decided', { secim: dv.secim })
    if (simdiMs >= dv.sonKararMs) throw new TrainHatasi('WINDOW_CLOSED', 'Decision window closed', { sonKararMs: dv.sonKararMs })
    const secim = p.data.secim
    const dolumlar: KalipDolumu[] = []
    let giris: number | null = null
    let adet: number | null = null
    if (secim === 'GIR') {
      if (!canli || canli.sembol !== tur.sembol) throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale')
      giris = canli.fiyat
      adet = c.size / giris
      dolumlar.push(dolum(c, simdiMs, giris, adet, yonDolumu(tur.karar.yon, true), 'canli-1s'))
    }
    return { durum: 'ACIK', dolumlar, durumVerisi: { ...dv, secim, secimMs: simdiMs, giris, adet } }
  },

  turYeri: { boyu: (s) => cagriSabitleri(s).tur, sayildiMi: cagriSayildiMi },

  // Blok 517 A3: sefer = ROUND yer verilmiş ve hepsi terminal (VOID yer dâhil; KUYRUK 24).
  seferTamamMi(turlar, sabitler) {
    const boyu = cagriSabitleri(sabitler).tur
    const yerler = yerleriCoz(turlar, (t) => gecerliTurYeri(t.durumVerisi.turYeri), (t) => cagriSayildiMi(t.durumVerisi), boyu)
    return turTamamMi(turlar.map((t, i) => ({ turYeri: yerler[i]!, terminal: TERMINAL_TUR_DURUMLARI.has(t.durum) })), 1, boyu)
  },

  ilerlet(sabitler, tur, kapanmisMumlar): KalipAdimi<CagriDurumu> {
    const c = cagriSabitleri(sabitler)
    const k = tur.karar
    const dv: CagriDurumu = { ...tur.durumVerisi }
    const mumlar = kapanmisMumlar.filter((m) => m.openTime >= k.kirilimMumMs)
    for (const m of mumlar) {
      if (m.closeTime - m.openTime + 1 !== c.ivMs) throw new RangeError(`cagri: ${c.aralik} olmayan mum (${m.openTime})`)
    }
    if (mumlar.length === 0) return { durum: tur.durum, dolumlar: [], durumVerisi: dv }
    // Kırılım mumu kapandıysa son karar anı geçmiştir (son karar ≤ kapanış): seçim yoksa SEÇİLMEDİ.
    if (dv.secim === null) {
      dv.secim = 'YOK'
      dv.secimMs = dv.sonKararMs
    }
    const dolumlar: KalipDolumu[] = []
    for (const m of mumlar) {
      if (dv.kirilimKapanisi === null) {
        if (m.openTime !== k.kirilimMumMs) {
          return { durum: 'VOID', dolumlar: [], durumVerisi: dv, sonuc: { void: 'gap', kirilimMumMs: k.kirilimMumMs, ilkMumMs: m.openTime } }
        }
        dv.kirilimKapanisi = m.close
        dv.kirilimHacmi = m.volume
        dv.dogrulandi = (k.yon > 0 ? m.close > k.seviye : m.close < k.seviye) && m.volume > k.ortHacim
        if (dv.secim === 'BEKLE' && dv.dogrulandi) {
          dv.giris = m.close
          dv.adet = c.size / m.close
          dolumlar.push(dolum(c, m.closeTime, m.close, dv.adet, yonDolumu(k.yon, true), `mum-${c.aralik}:${m.openTime}`))
        }
        continue
      }
      dv.sonraki += 1
      if (dv.sonraki < c.m) continue
      return bitir(c, tur, dv, m, dolumlar)
    }
    return { durum: tur.durum, dolumlar, durumVerisi: dv }
  },
}

function bitir(c: CagriSabitleri, tur: TurGorunumu<CagriAcilisi, CagriDurumu>, dv: CagriDurumu, x: Mum, dolumlar: KalipDolumu[]): KalipAdimi<CagriDurumu> {
  const k = tur.karar
  const cikis = x.close
  const tuttu = k.yon > 0 ? cikis > k.seviye : cikis < k.seviye
  const giris = dv.giris
  const girisDolumu = giris === null ? null : [...tur.dolumlar, ...dolumlar].find((d) => d.yon === yonDolumu(k.yon, true)) ?? null
  if (giris !== null && !girisDolumu) throw new RangeError('cagri: giriş dolumu kayıp')
  const cikisDolumu = giris === null ? null : dolum(c, x.closeTime, cikis, dv.adet!, yonDolumu(k.yon, false), `mum-${c.aralik}:${x.openTime}`)
  if (cikisDolumu) dolumlar.push(cikisDolumu)
  const f = pilotDolumu(c, giris, cikis, k.yon)
  const brutP1x = f ? isaretliP1x(f.gross!) : null
  const netP1x = f ? brutP1x! - girisDolumu!.ucretP1x - cikisDolumu!.ucretP1x : 0
  const cf = pilotDolumu(c, dv.kirilimFiyati, cikis, k.yon)!
  const cfBrut = isaretliP1x(cf.gross!)
  const cfGiris = dolumUcretiP1x(dv.kirilimFiyati, c.size / dv.kirilimFiyati, c.fee)
  const cfCikis = dolumUcretiP1x(cikis, c.size / dv.kirilimFiyati, c.fee)
  const sayilir = dv.secim !== 'YOK'
  const sonuc = {
    sonucTuru: tuttu ? 'tuttu' : 'geriDondu', // TS-K: cümle sözleşmesi `<dal>` + `<dal>-N` (tire yalnız devam satırı)
    sayilir,
    secim: dv.secim,
    yon: k.yon,
    seviye: k.seviye,
    ust: k.ust,
    alt: k.alt,
    ortHacim: k.ortHacim,
    kirilimFiyati: dv.kirilimFiyati,
    acildiMs: dv.acildiMs,
    sonKararMs: dv.sonKararMs,
    secimMs: dv.secimMs,
    kirilimKapanisi: dv.kirilimKapanisi,
    kirilimHacmi: dv.kirilimHacmi,
    dogrulandi: dv.dogrulandi,
    giris,
    cikis,
    cikisMumMs: x.openTime,
    tuttu,
    islem: giris !== null,
    brutP1x,
    ucretGirisP1x: girisDolumu?.ucretP1x ?? 0,
    ucretCikisP1x: cikisDolumu?.ucretP1x ?? 0,
    netP1x: f ? netP1x : null,
    /** "Almadığın yol" (pilot cfFill): kırılım anında girseydin, aynı ücretle. */
    karsiOlgu: { giris: dv.kirilimFiyati, brutP1x: cfBrut, ucretP1x: cfGiris + cfCikis, netP1x: cfBrut - cfGiris - cfCikis },
    basaBasYuzdesi: basaBasYuzdesi(c, k.yon),
    kaynakIzi: CAGRI_KURAL_IZI,
  }
  if (!sayilir) return { durum: 'KACIRILDI_GECERLI', dolumlar, durumVerisi: dv, sonuc }
  return { durum: 'KAPANDI', dolumlar, durumVerisi: dv, sonuc, netP1x }
}

// ─── Karne (pilot `stats(list)` P03:644-653 · kare 4 defter + kare 5) ───────

/** Karne girdisi: seferin turu (`SeferTurOzeti` alt kümesi; `ucretP1x` turun ödediği ücret). */
export interface CagriKarneTuru { durum: TrainTurDurumu; netP1x: number | null; ucretP1x?: number; sonuc: Record<string, unknown> | null }

const CAGRI_SECIM_ANAHTARLARI = ['GIR', 'BEKLE', 'GEC', 'YOK'] as const

/**
 * Sefer karnesi (Blok 533 · DENETIM-KAYIP P03 #19/#20/#28): puanlaması biten her çağrı (`sonuc.tuttu`
 * boolean — KAPANDI ve SEÇİLMEDİ) seçimine göre toplanır; VOID ayrı sayılır. Pilot alan adları:
 * seçim başına n · TUTTU · GERİ DÖNDÜ · işlem · NET (işlem yoksa null) · ücret; BEKLE'de şartın
 * durdurduğu (`dogrulandi === false`) ve onlardan geri dönen; bırakılan (GEÇ + SEÇİLMEDİ) ve
 * "girseydin" karşı olgu neti (`karsiOlgu.netP1x`, aynı ücretle). Hesap sunucuda (§3.11).
 */
export function cagriKarnesi(turlar: readonly CagriKarneTuru[]) {
  const biten = turlar.filter((t) => t.durum !== 'VOID' && t.sonuc !== null && typeof t.sonuc.tuttu === 'boolean').map((t) => t.sonuc!)
  const ucret = (r: Record<string, unknown>) => Number(r.ucretGirisP1x ?? 0) + Number(r.ucretCikisP1x ?? 0)
  const topla = (a: readonly number[]) => a.reduce((x, y) => x + y, 0)
  const secime = (secim: string) => {
    const a = biten.filter((r) => r.secim === secim)
    const islem = a.filter((r) => r.islem === true)
    return {
      n: a.length,
      tuttu: a.filter((r) => r.tuttu === true).length,
      geriDondu: a.filter((r) => r.tuttu === false).length,
      islem: islem.length,
      brutP1x: islem.length ? topla(islem.map((r) => Number(r.brutP1x))) : null,
      netP1x: islem.length ? topla(islem.map((r) => Number(r.netP1x))) : null,
      ucretP1x: topla(a.map(ucret)),
    }
  }
  const secimler = Object.fromEntries(CAGRI_SECIM_ANAHTARLARI.map((s) => [s, secime(s)])) as Record<(typeof CAGRI_SECIM_ANAHTARLARI)[number], ReturnType<typeof secime>>
  const islemler = biten.filter((r) => r.islem === true)
  const engel = biten.filter((r) => r.secim === 'BEKLE' && r.dogrulandi === false)
  const birakilan = biten.filter((r) => r.secim === 'GEC' || r.secim === 'YOK')
  const voidler = turlar.filter((t) => t.durum === 'VOID')
  return {
    secimler,
    kirilim: biten.length,
    tuttu: biten.filter((r) => r.tuttu === true).length,
    geriDondu: biten.filter((r) => r.tuttu === false).length,
    brutP1x: topla(islemler.map((r) => Number(r.brutP1x))),
    ucretP1x: topla(biten.map(ucret)),
    netP1x: topla(islemler.map((r) => Number(r.netP1x))),
    bekleEngel: { n: engel.length, geriDondu: engel.filter((r) => r.tuttu === false).length },
    birakilan: {
      n: birakilan.length,
      tuttu: birakilan.filter((r) => r.tuttu === true).length,
      karsiOlguNetP1x: topla(birakilan.map((r) => Number((r.karsiOlgu as { netP1x?: unknown } | undefined)?.netP1x ?? 0))),
    },
    void: { n: voidler.length, ucretP1x: topla(voidler.map((t) => t.ucretP1x ?? 0)) },
  }
}

// ─── Sunucu: çağrı açma kapısı (pilot S.call · busy · counted) ──────────────

/** Kapının okuduğu tur özeti (aynı seferin cagri turları). */
export interface CagriTurOzeti {
  sembol: string
  durum: TrainTurDurumu
  durumVerisi: CagriDurumu
}

/**
 * Bu sefere bu sembolde yeni çağrı açılabilir mi?
 *  · karar bekleyen çağrı yok (pilot `S.call`: aynı anda TEK çağrı, sembolden bağımsız)
 *  · sembolde puanlanmakta olan çağrı yok (pilot `busy`; SEÇİLMEDİ de puanlanırken meşgul)
 *  · seferde YER VERİLMİŞ çağrı < ROUND (Blok 517 A3 · KUYRUK 24): karar verilmiş çağrı
 *    sonradan VOID olsa da yerini tutar, yeri yeniden verilmez; yeri yazılmamış eski
 *    kayıt seçimiyle sayılır (göç yok). Sonrakiler yeni sefer.
 */
export function cagriAcilabilirMi(sabitler: DersSabitleri, turlar: readonly CagriTurOzeti[], sembol: string, simdiMs: number): boolean {
  const c = cagriSabitleri(sabitler)
  const aktif = turlar.some((t) => t.durum === 'BEKLIYOR' && t.durumVerisi.secim === null && simdiMs < t.durumVerisi.sonKararMs)
  const mesgul = turlar.some((t) => t.sembol === sembol && !TERMINAL_TUR_DURUMLARI.has(t.durum))
  const karar = turlar.filter((t) => gecerliTurYeri(t.durumVerisi.turYeri) !== null || cagriSayildiMi(t.durumVerisi)).length
  return !aktif && !mesgul && karar < c.tur
}

export type P03IzlemeHali = (typeof P03_IZLEME_HALLERI)[number]

/** Uzaklık: işaretli (fiyat sınırın ötesindeyse eksi). `yuzde` = fark ÷ fiyat × 100 (pilot `dist`). */
export interface P03Uzaklik { yuzde: number; fiyat: number }
export interface P03IzlemeSatiri {
  sembol: string
  ust: number
  alt: number
  fiyat: number
  yukariUzaklik: P03Uzaklik
  asagiUzaklik: P03Uzaklik
  hal: P03IzlemeHali
  /** `disarida`: hangi sınırın ötesinde; öteki hallerde null. */
  disariYon: CagriYonu | null
  /** `puanlaniyor`: puanlanan kapanmış mum (pilot `e.after`); öteki hallerde null. */
  puanlanan: number | null
  puanMumu: number
  /** `kirilim` · `puanlaniyor`: çağrının kırılım (olay) mumunun açılışı; öteki hallerde null. */
  olayMumuMs: number | null
}

/**
 * R3-PLAN (g) · KARAR 146 — P03 izleme ızgarası (pilot P03-T014:633-636 `dist` · :701-732 sembol sekmesi +
 * izleme). Aralık algılayıcının kendi `cagriAraligi`ndan, taze kapısı worker'ınkiyle aynı (`canliTazeMi` +
 * `aralikTazeMi`); hal önceliği pilot sırası: karar bekleyen çağrı (BREAK) › puanlanan çağrı (SCORING) ›
 * fiyat aralık dışında (OUTSIDE) › izliyor. Bir sembolün taze fiyatı ya da aralığı yoksa null (OFFLINE).
 */
export function p03Izleme(
  sabitler: DersSabitleri,
  g: {
    araliklar: Readonly<Record<string, CagriAraligi | null>>
    canli: Readonly<Record<string, CanliFiyat | null>>
    turlar: readonly (CagriTurOzeti & { kirilimMumMs: number })[]
    simdiMs: number
    tazeMs: number
  },
): P03IzlemeSatiri[] | null {
  const c = cagriSabitleri(sabitler)
  const satirlar: P03IzlemeSatiri[] = []
  for (const sym of c.semboller) {
    const a = g.araliklar[sym] ?? null
    const f = g.canli[sym] ?? null
    if (!f || f.sembol !== sym || !canliTazeMi(f, g.simdiMs, g.tazeMs) || !a || !aralikTazeMi(sabitler, a, f.zamanMs)) return null
    const p = f.fiyat
    const bekleyen = g.turlar.find((t) => t.sembol === sym && kopusVoidEdilirMi(t, g.simdiMs))
    const puanlanan = bekleyen ? undefined : g.turlar.find((t) => t.sembol === sym && !TERMINAL_TUR_DURUMLARI.has(t.durum))
    const disari: CagriYonu | null = p > a.ust ? 1 : p < a.alt ? -1 : null
    const hal: P03IzlemeHali = bekleyen ? 'kirilim' : puanlanan ? 'puanlaniyor' : disari !== null ? 'disarida' : 'izliyor'
    const olay = bekleyen ?? puanlanan
    satirlar.push({
      sembol: sym, ust: a.ust, alt: a.alt, fiyat: p,
      yukariUzaklik: { yuzde: ((a.ust - p) / p) * 100, fiyat: a.ust - p },
      asagiUzaklik: { yuzde: ((p - a.alt) / p) * 100, fiyat: p - a.alt },
      hal,
      disariYon: hal === 'disarida' ? disari : null,
      puanlanan: puanlanan ? puanlanan.durumVerisi.sonraki : null,
      puanMumu: c.m,
      olayMumuMs: olay ? olay.kirilimMumMs : null,
    })
  }
  return satirlar
}

/**
 * Canlı veri karar penceresinde koptu mu? Pilot (:511) kopuşta açık çağrıyı
 * geçersiz sayar ("offline"); karar verilmiş ya da puanlanan tur BEKLER ve
 * bağlantı dönünce gerçek mumla puanlanır (§3.7). Bu yüklem yalnız karar
 * penceresindeki turu işaretler → çağıran `voidEt(turId, 'offline')`.
 */
export function kopusVoidEdilirMi(tur: { durum: TrainTurDurumu; durumVerisi: CagriDurumu }, simdiMs: number): boolean {
  return tur.durum === 'BEKLIYOR' && tur.durumVerisi.secim === null && simdiMs < tur.durumVerisi.sonKararMs
}

type TurAcGirdisi = Parameters<BellekTurMotoru['turAc']>[0]
type KararGirdisi = Parameters<BellekTurMotoru['kararVer']>

/**
 * Sunucunun kırılım işleyicisi: aralığı GERÇEK kapanmış mumlardan kendisi
 * hesaplar (çağıran aralık veremez → uydurma kırılım yok), kapı açıksa turu
 * `oyuncuKarari=false` ile açar. Kapı kapalıysa null.
 */
export function cagriAc<T>(
  motor: { turAc(g: TurAcGirdisi): T },
  g: {
    seferId: string
    sabitler: DersSabitleri
    kapanmisMumlar: readonly Mum[]
    yon: CagriYonu
    canli: CanliFiyat
    turlar: readonly CagriTurOzeti[]
  },
): T | null {
  const c = cagriSabitleri(g.sabitler)
  const aralik = cagriAraligi(g.sabitler, g.kapanmisMumlar)
  if (!aralik || !aralikTazeMi(g.sabitler, aralik, g.canli.zamanMs)) return null
  if (!cagriAcilabilirMi(g.sabitler, g.turlar, g.canli.sembol, g.canli.zamanMs)) return null
  const kirilimMumMs = aralik.sonMumMs + c.ivMs
  const karar: CagriAcilisi = {
    sembol: g.canli.sembol,
    yon: g.yon,
    kirilimMumMs,
    aralikSonMumMs: aralik.sonMumMs,
    ust: aralik.ust,
    alt: aralik.alt,
    seviye: g.yon > 0 ? aralik.ust : aralik.alt,
    ortHacim: aralik.ortHacim,
  }
  return motor.turAc({
    seferId: g.seferId,
    kalip: 'cagri',
    karar,
    canli: g.canli,
    idemKey: `cagri:${g.seferId}:${g.canli.sembol}:${kirilimMumMs}`,
    oyuncuKarari: false,
  })
}

// ─── Uç işleyicileri (route TS-1 bağlar; `train.route.ts` bu dilimde değişmez) ─

/** POST /tur/:id/karar — zarf `KararGovdesiSemasi`, iç gövde kalıbın Zod'u (`kararVer`). */
export function cagriKarariIsle<T>(motor: { kararVer(...a: KararGirdisi): T }, turId: string, govde: unknown, canli: CanliFiyat | null): T {
  const p = KararGovdesiSemasi.safeParse(govde)
  if (!p.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid decision body')
  return motor.kararVer(turId, p.data.karar, canli)
}

/** POST /sefer/:id/tur (kalip `cagri`) — oyuncu çağrı AÇAMAZ: çağrıyı piyasanın kırılımı açar. */
export function cagriTurAcIsle(_govde: unknown): never {
  throw new TrainHatasi('INVALID_DECISION', 'Calls open on a live range breakout, not on request', { kalip: 'cagri' })
}

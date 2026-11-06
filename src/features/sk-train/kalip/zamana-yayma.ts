/**
 * TRAIN · KALIP `zamana-yayma` — P06 (Y012) alım parçası yürütücü (TS-2e, 2026-10-02).
 * TRAIN-MIMARI-NOTU §3.6 satırı · §8.1 TS-2e · DERSLER KARAR 3 · 5 · 10.
 *
 * DERS (pilot `icerik/pilotlar/P06-Y012-zamana-yayma.html`, kural kodu satır
 * 319-399; içerik DEĞİŞMEZ — KARAR 10): aynı tutar, aynı canlı fiyat, iki plan
 * aynı anda başlar. HEPSİ ŞİMDİ (`now`, pilotta A) tutarın tamamını START'ta
 * alır; PARÇALI (`spread`, pilotta B) tutarı n eşit parçaya böler, ilk parça
 * START'ta, sonrakiler her aralıkta; son parça kalanı alır. Satış yok: bitişte
 * (START + n × aralık) değer bitiş fiyatıyla ölçülür, çıkış dolumu ve çıkış
 * ücreti yoktur. Her alım dolumu dolum tutarının %0,1'ini NAKİTTEN, tutarın
 * ÜSTÜNE öder (KARAR 3); coin = dolum tutarı ÷ fiyat. Oyuncu hangi planı
 * "gerçekte seçeceğini" işaretler (`secim`); ikisi birlikte koşar.
 *
 * PORT: `yeniSefer` · `parcaAl` · `isaretle` · `ozetle` · `basabas` ve karne
 * ifadeleri (fark, berabere eşiği, yumuşattı mı) pilotun aritmetiğiyle AYNI
 * işlem sırasında yazıldı → aynı girdide bit bit aynı sonuç (vektör testi
 * `toBe` ile karşılaştırır). Pilot alan adları iç durumda aynen yaşar.
 *
 * DOLUM FİYATI = O ANIN CANLI FİYATI. Ders metni (`dersler/p06.json`
 * `nasilCalisir` 20 · 28): "Each slice buys at the live price of that moment" ·
 * "Leave the app: the server buys every slice". Parça k'nın plan saati
 * T_k = START + k × aralık; bitiş T_n. Parça/bitiş, zamanı T'ye eşit ya da
 * sonra olan İLK gerçek FİYAT ÖRNEĞİNDEN dolar:
 *   · oyuncu olsun olmasın sunucu yürütür (KARAR 5): worker T anında canlı
 *     `market:ticks:<SYM>:1s` örneğini verir (`kaynak: 'canli-1s'`);
 *   · kopuşta (KARAR 33) aynı borsanın gerçek geçmiş kaydı: Binance aggTrades,
 *     T'ye eşit/sonraki ilk işlem (`kaynak: 'aggTrade:<id>'`); kayıt
 *     alınamazsa tur VOID (worker `voidEt`, tavan TS-1). Tahmin/ara değer yok.
 *   · Borsada T_k ile sonraki plan saati arasında hiç işlem yoksa ilk kayıt
 *     birden çok parçayı doldurur (her biri ayrı ücretle; pilotun "uyanınca her
 *     tikte bir parça" davranışı).
 * Fiyat örneği = `fiyatOrnegi()` biçimli `Mum` (openTime = closeTime = işlem
 * anı, O=H=L=C, `kaynak` zorunlu). START dolumları `ac`ta canlı fiyattan
 * (`canli-1s`, `TAZE_MS`; bayatsa MARKET_OFFLINE); START anı = örneğin zamanı.
 *
 * YOL (en kötü / en iyi an, dip–tepe): kapanmış dakika hizalı **1m** mumların
 * O·H·L·C'si + dolum fiyatları + parça olmayan örnekler (pilot 1 sn miniTicker
 * işaretler). Bir dolum anını İÇEREN 1m mum yola KATILMAZ: içindeki fiyatın
 * dolumdan önce mi sonra mı olduğu bilinmez (yanlış eşleme yok); START'ı içeren
 * mum da atlanır (START öncesi fiyat taşır). Mum, dolum anını kapsama ihtimali
 * varken bekletilir (`bekleyen`); sonraki kayıt hükmü verir. Daha ince yol için
 * worker o dakikaya örnek (1s) verebilir; kalıp onları yol fiyatı sayar.
 * Kapanmamış mum/örnek hiç gelmez (motor süzer); ileriye bakan fiyat yok.
 *
 * DEFTER: tur = bütün plan (seri plan tamamlanınca BİR kez sayar, §3.6). Turun
 * dolumları (KARAR 2 defter) = oyuncunun SEÇTİĞİ planın dolumları; öteki plan
 * karşılaştırmadır, dolumları ücretleriyle `sonuc.planlar`da tam kayıtlı.
 * `netP1x` = seçilen planın net K/Z'si (brüt cent − defterdeki ücretler).
 * Ücret dolum başına `dolumUcretiP1x` (terminal yuvarlaması, TS-0); pilotun
 * kayan nokta toplamıyla farkı vektörde ayrı alan (`yuvarlamaFarkiP1x`).
 *
 * PLANI BIRAKMA (pilot "SEFERİ BIRAK", kararVer `{eylem:'birak'}`): pilotta
 * sefer atılır, karne yok. Sunucuda kayıt silinmez → tur VOID
 * (`sonuc.void = 'BIRAKILDI'`), net/seri/ödül yok, sefer açık kalır (yeni plan
 * kurulabilir). Plan süresi dolduktan sonra bırakma yok (WINDOW_CLOSED: sonuç
 * belirlendi, karne geliyor).
 *
 * ⚠ SAF: DB/Redis/saat yok; `Date.now()` yok.
 */
import { z } from 'zod'

import type { Mum } from '../../market/klines.service'
import { TurAcGovdesiSemasi, KararGovdesiSemasi } from '../train.schema'
import { p14KipiMi } from './zamana-yayma-kip'
import { p14Kalibi } from './zamana-yayma-p14'
import {
  type CanliFiyat,
  type DersSabitleri,
  type KalipAdimi,
  type KalipAcilisi,
  type KalipDolumu,
  type TrainKalibi,
  TrainHatasi,
  dolumUcretiP1x,
  sayiSabiti,
} from '../kalip.arayuz'

export const ZAMANA_YAYMA = 'zamana-yayma' as const

/** Yol beslemesi: kapanmış 1m mumlar (+ dolum için fiyat örnekleri; yukarıda "DOLUM FİYATI"). */
export const YURUTME_ARALIGI = '1m'
const DAKIKA_MS = 60_000

/** Tek gerçek fiyat kaydı: canlı 1s tik ya da aggTrade. `Mum` biçimi (motor süzgeci + sıralaması aynen işler). */
export interface FiyatOrnegi extends Mum {
  kaynak: string
}
/** Fiyat örneği kur (worker ve testler için TEK biçim). */
export function fiyatOrnegi(zamanMs: number, fiyat: number, kaynak: string): FiyatOrnegi {
  return { openTime: zamanMs, closeTime: zamanMs, open: fiyat, high: fiyat, low: fiyat, close: fiyat, volume: 0, kaynak }
}

/** Pilot plan anahtarları (`PLAN={now,spread}`, satır 326). */
export const PLANLAR = ['now', 'spread'] as const
export type PlanId = (typeof PLANLAR)[number]

/** Plan aralığı → ms (pilot `IVS`, satır 323; `SZ5ZQNBT`). */
export const ARALIK_MS: Readonly<Record<string, number>> = { '1m': 60e3, '1h': 36e5, '4h': 4 * 36e5, '1d': 864e5 }

/**
 * Ders sabitleri — pilottan aynen, her biri kaynak izi kodlu. Ders JSON'u
 * (`src/content/sk/train/dersler/p06.json`, TS-3) bunları AYNI adla taşır;
 * kalıp çalışırken değeri YALNIZ oradan okur (bu tablo referans + test).
 *   FEE        satır 319 `const FEE=0.001`                      UCT88WB1 (KARAR 3)
 *   TUTARLAR   satır 330 `AMTS=[1000,5000,10000]` (VIRTUAL $)   BK69CW0G
 *   PARCALAR   satır 330 `NS=[4,7,10,14]`                        SZ5ZQNBT
 *   ARALIKLAR  satır 328 `IVS` 1m/1h/4h/1d                       SZ5ZQNBT
 *   SEMBOLLER  satır 327 `SYMS` BTC/ETH/SOL USDT                 FKFSJ7D8
 *   BERABERE   satır 556 `tie=r.amount*0.001`                    SZ5ZQNBT
 * Liste sabitleri virgüllü dizedir (`DersSabiti.deger` sayı|dize|mantık).
 */
export const P06_SABITLERI = {
  FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' },
  TUTARLAR: { deger: '1000,5000,10000', kaynakIzi: 'BK69CW0G' },
  PARCALAR: { deger: '4,7,10,14', kaynakIzi: 'SZ5ZQNBT' },
  ARALIKLAR: { deger: '1m,1h,4h,1d', kaynakIzi: 'SZ5ZQNBT' },
  SEMBOLLER: { deger: 'BTCUSDT,ETHUSDT,SOLUSDT', kaynakIzi: 'FKFSJ7D8' },
  BERABERE: { deger: 0.001, kaynakIzi: 'SZ5ZQNBT' },
} as const satisfies DersSabitleri

/** Virgüllü liste sabiti; yoksa ya da boşsa hata (sabit uydurulmaz). */
function listeSabiti(sabitler: DersSabitleri, ad: string): string[] {
  const s = sabitler[ad]
  if (!s || typeof s.deger !== 'string') throw new RangeError(`train: liste sabiti yok: ${ad}`)
  const l = s.deger.split(',').map((x) => x.trim())
  if (l.length === 0 || l.some((x) => x === '')) throw new RangeError(`train: liste sabiti bozuk: ${ad}`)
  return l
}
function sayiListesi(sabitler: DersSabitleri, ad: string): number[] {
  return listeSabiti(sabitler, ad).map((x) => {
    const n = Number(x)
    if (!Number.isSafeInteger(n) || n <= 0) throw new RangeError(`train: liste sabiti sayı değil: ${ad}=${x}`)
    return n
  })
}

// ─── KARAR (Zod) ────────────────────────────────────────────────────────────

/** POST /sefer/:id/tur `karar` gövdesi: pilot kare 2 seçicileri (hepsi zorunlu; pilotta seçim yoksa START kilitli). */
export const ZamanaYaymaKarariSemasi = z
  .object({
    sembol: z.string(),
    /** VIRTUAL $ (tamsayı). */
    tutar: z.number().int().positive(),
    parca: z.number().int().positive(),
    aralik: z.string(),
    secim: z.enum(PLANLAR),
  })
  .strict()
export type ZamanaYaymaKarari = z.infer<typeof ZamanaYaymaKarariSemasi>

/** POST /tur/:id/karar gövdesi: planı bırak (pilot "SEFERİ BIRAK"). */
export const ZamanaYaymaTurIciKarariSemasi = z.object({ eylem: z.literal('birak') }).strict()

// ─── İÇ DURUM (pilot `r` nesnesi; JSON-güvenli) ─────────────────────────────

export interface ParcaDolumu {
  t: number
  p: number
  usd: number
  q: number
  fee: number
  ucretP1x: number
  kaynak: string
}

export interface ZamanaYaymaDurumu {
  sym: string
  amount: number
  n: number
  iv: string
  ivMs: number
  pick: PlanId
  startAt: number
  endAt: number
  slice: number
  fee: number
  A: { qty: number; entry: number; fee: number; worst: number; best: number; fill: ParcaDolumu }
  B: { qty: number; spent: number; fee: number; worst: number; best: number; fills: ParcaDolumu[] }
  low: number
  high: number
  /** Dolum anını kapsayabilecek, hükmü bekleyen 1m mum (yol için). */
  bekleyen: { openTime: number; closeTime: number; open: number; high: number; low: number; close: number } | null
}

/** Pilot `yeniSefer` (satır 370): A tutarın tamamını, B ilk parçayı p'den alır; sonra `isaretle`. */
function yeniSefer(c: ZamanaYaymaKarari, ivMs: number, fee: number, p: number, t: number, kaynak: string): ZamanaYaymaDurumu {
  const qtyA = c.tutar / p
  const r: ZamanaYaymaDurumu = {
    sym: c.sembol, amount: c.tutar, n: c.parca, iv: c.aralik, ivMs, pick: c.secim, startAt: t, endAt: t + c.parca * ivMs,
    slice: c.tutar / c.parca, fee,
    A: { qty: qtyA, entry: p, fee: c.tutar * fee, worst: 0, best: 0, fill: { t, p, usd: c.tutar, q: qtyA, fee: c.tutar * fee, ucretP1x: dolumUcretiP1x(p, qtyA, fee), kaynak } },
    B: { qty: 0, spent: 0, fee: 0, worst: 0, best: 0, fills: [] },
    low: p, high: p, bekleyen: null,
  }
  parcaAl(r, p, t, kaynak)
  isaretle(r, p)
  return r
}

/** Pilot `parcaAl` (satır 376): son parça kalanı alır; ücret dolum tutarının FEE katı. */
function parcaAl(r: ZamanaYaymaDurumu, p: number, t: number, kaynak: string): ParcaDolumu {
  const son = r.B.fills.length === r.n - 1
  const usd = son ? r.amount - r.B.spent : r.slice
  const q = usd / p, fee = usd * r.fee
  r.B.qty += q
  r.B.spent += usd
  r.B.fee += fee
  const d: ParcaDolumu = { t, p, usd, q, fee, ucretP1x: dolumUcretiP1x(p, q, r.fee), kaynak }
  r.B.fills.push(d)
  return d
}

/* pilot satır 381-384 */
const degerA = (r: ZamanaYaymaDurumu, p: number) => r.A.qty * p
const degerB = (r: ZamanaYaymaDurumu, p: number) => r.B.qty * p + (r.amount - r.B.spent)
const ortA = (r: ZamanaYaymaDurumu) => (r.amount + r.A.fee) / r.A.qty
const ortB = (r: ZamanaYaymaDurumu) => (r.B.spent + r.B.fee) / r.B.qty

/** Pilot `isaretle` (satır 385): dip/tepe + iki planın en kötü/en iyi net anı (grafik örnekleri yok — gösterim). */
function isaretle(r: ZamanaYaymaDurumu, p: number): void {
  r.low = Math.min(r.low, p)
  r.high = Math.max(r.high, p)
  const a = degerA(r, p) - r.amount - r.A.fee, b = degerB(r, p) - r.amount - r.B.fee
  r.A.worst = Math.min(r.A.worst, a)
  r.A.best = Math.max(r.A.best, a)
  r.B.worst = Math.min(r.B.worst, b)
  r.B.best = Math.max(r.B.best, b)
}

/** Pilot `ozetle` (satır 393) çıktısının bir planı. */
export interface PilotPlanOzeti {
  avg: number
  qty: number
  final: number
  fee: number
  fills: number
  gross: number
  pl: number
  worst: number
  best: number
  range: number
  vsLow: number
}

function ozetle(r: ZamanaYaymaDurumu, p: number): { A: PilotPlanOzeti; B: PilotPlanOzeti } {
  const A = { avg: ortA(r), qty: r.A.qty, final: degerA(r, p), fee: r.A.fee, fills: 1 } as PilotPlanOzeti
  const B = { avg: ortB(r), qty: r.B.qty, final: degerB(r, p), fee: r.B.fee, fills: r.B.fills.length } as PilotPlanOzeti
  for (const [o, s] of [[A, r.A], [B, r.B]] as const) {
    o.gross = o.final - r.amount
    o.pl = o.gross - o.fee
    o.worst = s.worst
    o.best = s.best
    o.range = s.best - s.worst
    o.vsLow = (o.avg / r.low - 1) * 100
  }
  return { A, B }
}

/** Pilot `basabas` (satır 405): net 0 fiyatına gereken hareket. */
export const basabas = (avg: number, endP: number) => ({ d: avg - endP, p: (avg / endP - 1) * 100 })
/** Pilot `r2` (satır 340). */
const r2 = (v: number) => Math.round(v * 100) / 100

const kopya = (r: ZamanaYaymaDurumu): ZamanaYaymaDurumu => JSON.parse(JSON.stringify(r)) as ZamanaYaymaDurumu

// ─── SONUÇ ──────────────────────────────────────────────────────────────────

export interface PlanSonucu {
  ort: number
  adet: number
  sonDeger: number
  brut: number
  ucret: number
  net: number
  enKotu: number
  enIyi: number
  genislik: number
  diptenUzakYuzde: number
  dolumSayisi: number
  basabas: { fark: number; yuzde: number }
  /** Defter birimi (P1X = cent): brüt en yakın cent, ücret dolum başına (terminal), net = brüt − ücret. */
  brutP1x: number
  ucretP1x: number
  netP1x: number
  dolumlar: Array<{ zamanMs: number; fiyat: number; usd: number; adet: number; ucretP1x: number; kaynak: string }>
}

function planSonucu(o: PilotPlanOzeti, endP: number, amount: number, dolumlar: readonly ParcaDolumu[]): PlanSonucu {
  const be = basabas(o.avg, endP)
  const brutP1x = Math.round(o.final * 100) - amount * 100
  const ucretP1x = dolumlar.reduce((a, d) => a + d.ucretP1x, 0)
  return {
    ort: o.avg, adet: o.qty, sonDeger: o.final, brut: o.gross, ucret: o.fee, net: o.pl, enKotu: o.worst, enIyi: o.best,
    genislik: o.range, diptenUzakYuzde: o.vsLow, dolumSayisi: o.fills, basabas: { fark: be.d, yuzde: be.p },
    brutP1x, ucretP1x, netP1x: brutP1x - ucretP1x,
    dolumlar: dolumlar.map((d) => ({ zamanMs: d.t, fiyat: d.p, usd: d.usd, adet: d.q, ucretP1x: d.ucretP1x, kaynak: d.kaynak })),
  }
}

/** Seçilen planın defter dolumları (pilot A = now, B = spread). */
const planDolumlari = (r: ZamanaYaymaDurumu, plan: PlanId): ParcaDolumu[] => (plan === 'now' ? [r.A.fill] : r.B.fills)
const dolum = (d: ParcaDolumu): KalipDolumu => ({ zamanMs: d.t, fiyat: d.p, adet: d.q, yon: 'BUY', ucretP1x: d.ucretP1x, kaynak: d.kaynak })

export interface ZamanaYaymaSonucu {
  kalip: typeof ZAMANA_YAYMA
  plan: ZamanaYaymaKarari
  baslangicMs: number
  /** Plan bitişi (START + n × aralık). */
  planBitisMs: number
  /** Bitiş fiyatının alındığı an (planBitisMs'e eşit/sonraki ilk gerçek fiyat örneği). */
  bitisMs: number
  bitisFiyati: number
  /** Bitiş fiyatının kaydı (`canli-1s` ya da `aggTrade:<id>`). */
  bitisKaynagi: string
  dip: number
  tepe: number
  dipTepeYuzde: number
  planlar: Record<PlanId, PlanSonucu>
  /** Pilot karne: d = parçalı net − hepsi-şimdi net; |d| ≤ berabere eşiği → önde yok. */
  fark: number
  berabereEsigi: number
  onde: PlanId | null
  /** Pilot `yumusak`: r2(parçalı en kötü − hepsi-şimdi en kötü) > 0. */
  yumusatti: boolean
  /** Seçilen plan önde mi; berabere → null. */
  secimOnde: boolean | null
  netP1x: number
  ucretP1x: number
}

/** Pilot `ozetle` + `karneCiz` + `cumle` hesapları (satır 393-397, 556-557, 607). */
function sonucla(r: ZamanaYaymaDurumu, p: number, t: number, kaynak: string, berabereOrani: number): ZamanaYaymaSonucu {
  const o = ozetle(r, p)
  const now = planSonucu(o.A, p, r.amount, [r.A.fill])
  const spread = planSonucu(o.B, p, r.amount, r.B.fills)
  const d = o.B.pl - o.A.pl, tie = r.amount * berabereOrani
  const onde: PlanId | null = Math.abs(d) <= tie ? null : d > 0 ? 'spread' : 'now'
  const secilen = r.pick === 'now' ? now : spread
  return {
    kalip: ZAMANA_YAYMA,
    plan: { sembol: r.sym, tutar: r.amount, parca: r.n, aralik: r.iv, secim: r.pick },
    baslangicMs: r.startAt, planBitisMs: r.endAt, bitisMs: t, bitisFiyati: p, bitisKaynagi: kaynak,
    dip: r.low, tepe: r.high, dipTepeYuzde: (r.high / r.low - 1) * 100,
    planlar: { now, spread },
    fark: d, berabereEsigi: tie, onde, yumusatti: r2(o.B.worst - o.A.worst) > 0,
    secimOnde: onde === null ? null : onde === r.pick,
    netP1x: secilen.netP1x, ucretP1x: secilen.ucretP1x,
  }
}

// ─── ANLIK (kare 3 plan tablosu; istemci hesaplamaz) ────────────────────────

export interface ZamanaYaymaAnlik {
  parca: number
  toplamParca: number
  /** Sıradaki parçanın plan saati (pilot geri sayımı); hepsi alındıysa null. */
  siradakiParcaMs: number | null
  planBitisMs: number
  fiyat: number
  planlar: Record<PlanId, { ort: number; adet: number; nakit: number; deger: number; ucret: number; net: number; enKotu: number }>
  /** Pilot kare 3 "FARK": (parçalı değer − ücret) − (hepsi-şimdi değer − ücret). */
  fark: number
}

/**
 * Açık turun o anki tablosu (pilot `seferCiz` + `planTablo`, satır 476-519):
 * canlı fiyat önce `isaretle`nir (pilotta akış her tikte yapar), sonra okunur.
 * Saf: durum kopyalanır, değişmez.
 */
export function zamanaYaymaAnlik(durum: ZamanaYaymaDurumu, fiyat: number): ZamanaYaymaAnlik {
  if (!(fiyat > 0) || !Number.isFinite(fiyat)) throw new RangeError(`train: geçersiz fiyat ${fiyat}`)
  const r = kopya(durum)
  isaretle(r, fiyat)
  const nf = r.B.fills.length
  const vA = degerA(r, fiyat), vB = degerB(r, fiyat)
  return {
    parca: nf, toplamParca: r.n, siradakiParcaMs: nf < r.n ? r.startAt + nf * r.ivMs : null, planBitisMs: r.endAt, fiyat,
    planlar: {
      now: { ort: ortA(r), adet: r.A.qty, nakit: 0, deger: vA, ucret: r.A.fee, net: vA - r.amount - r.A.fee, enKotu: r.A.worst },
      spread: { ort: ortB(r), adet: r.B.qty, nakit: r.amount - r.B.spent, deger: vB, ucret: r.B.fee, net: vB - r.amount - r.B.fee, enKotu: r.B.worst },
    },
    fark: (vB - r.B.fee) - (vA - r.A.fee),
  }
}

// ─── KALIP ──────────────────────────────────────────────────────────────────

/** Kayıt türü: dakika hizalı kapanmış 1m mum ya da tek fiyat örneği (kaynaklı). Başka biçim hata (sessiz yanlış takvim yok). */
function kayitTuru(m: Mum): 'mum' | 'ornek' {
  for (const v of [m.open, m.high, m.low, m.close]) {
    if (!Number.isFinite(v) || v <= 0) throw new RangeError(`train: bozuk kayıt ${m.openTime}`)
  }
  if (m.closeTime === m.openTime) {
    const k = (m as Partial<FiyatOrnegi>).kaynak
    if (typeof k !== 'string' || k === '') throw new RangeError(`train: kaynaksız fiyat örneği ${m.openTime}`)
    if (!(m.open === m.high && m.high === m.low && m.low === m.close)) throw new RangeError(`train: fiyat örneği tek fiyat ister ${m.openTime}`)
    return 'ornek'
  }
  if (m.closeTime - m.openTime + 1 !== DAKIKA_MS || m.openTime % DAKIKA_MS !== 0) {
    throw new RangeError(`train: zamana-yayma 1m mum ya da fiyat örneği ister (${m.openTime})`)
  }
  return 'mum'
}

/** Sıradaki olayın plan saati: parça k (START + k × aralık) ya da bitiş. */
const siradakiOlay = (r: ZamanaYaymaDurumu) => (r.B.fills.length < r.n ? r.startAt + r.B.fills.length * r.ivMs : r.endAt)

/** Worker (TS-1) için: açık turun sıradaki olay saati — o an canlı 1s örnek, kopuşta o saatten sonraki ilk aggTrade verilir. */
export function zamanaYaymaSiradakiOlayMs(durum: ZamanaYaymaDurumu): number {
  return siradakiOlay(durum)
}

/** Bir 1m mumun fiyatlarını yola işler (dolum anını içermediği bilinen mum). */
function yolaIsle(r: ZamanaYaymaDurumu, m: { open: number; high: number; low: number; close: number }): void {
  for (const p of [m.open, m.high, m.low, m.close]) isaretle(r, p)
}

export const zamanaYaymaKalibi: TrainKalibi<ZamanaYaymaKarari, ZamanaYaymaDurumu> = {
  id: ZAMANA_YAYMA,
  canliFiyatGerekir: true,

  dogrula(sabitler, karar) {
    if (p14KipiMi(sabitler)) return p14Kalibi.dogrula(sabitler, karar) as never // P14-PLAN §6 K3: kip dağıtımı
    const k = ZamanaYaymaKarariSemasi.safeParse(karar)
    if (!k.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid plan', { hatalar: k.error.issues.map((i) => i.path.join('.')) })
    const c = k.data
    const izin: Array<[keyof ZamanaYaymaKarari, boolean]> = [
      ['sembol', listeSabiti(sabitler, 'SEMBOLLER').includes(c.sembol)],
      ['tutar', sayiListesi(sabitler, 'TUTARLAR').includes(c.tutar)],
      ['parca', sayiListesi(sabitler, 'PARCALAR').includes(c.parca)],
      ['aralik', listeSabiti(sabitler, 'ARALIKLAR').includes(c.aralik) && ARALIK_MS[c.aralik] !== undefined],
    ]
    const disari = izin.filter(([, ok]) => !ok).map(([ad]) => ad)
    if (disari.length) throw new TrainHatasi('INVALID_DECISION', 'Plan option is not offered', { hatalar: disari })
    return c
  },

  ac(sabitler, karar, canli): KalipAcilisi<ZamanaYaymaDurumu> {
    if (p14KipiMi(sabitler)) return p14Kalibi.ac(sabitler, karar as never, canli) as never // K3: kip dağıtımı
    if (!canli) throw new TrainHatasi('MARKET_OFFLINE', 'No live price')
    if (canli.sembol !== karar.sembol) throw new RangeError(`train: canlı fiyat ${canli.sembol}, plan ${karar.sembol}`)
    const r = yeniSefer(karar, ARALIK_MS[karar.aralik]!, sayiSabiti(sabitler, 'FEE'), canli.fiyat, canli.zamanMs, 'canli-1s')
    return { durum: 'ACIK', sembol: karar.sembol, aralik: YURUTME_ARALIGI, dolumlar: planDolumlari(r, r.pick).map(dolum), durumVerisi: r }
  },

  ilerlet(sabitler, tur, kayitlar): KalipAdimi<ZamanaYaymaDurumu> {
    if (p14KipiMi(sabitler)) return p14Kalibi.ilerlet(sabitler, tur as never, kayitlar) as never // K3: kip dağıtımı
    const r = kopya(tur.durumVerisi)
    const yeni: ParcaDolumu[] = []
    // aynı anda örnek önce (dakika sınırındaki işlem o dakikanın mumundan önce/eşit)
    const sirali = kayitlar.map((m) => ({ m, tur: kayitTuru(m) }))
      .sort((a, b) => a.m.openTime - b.m.openTime || (a.tur === b.tur ? 0 : a.tur === 'ornek' ? -1 : 1))
    for (const { m, tur: kt } of sirali) {
      if (m.openTime < r.startAt) continue // START öncesi kayıt ya da START'ı içeren mum
      if (kt === 'mum') {
        // bekleyen mumdan sonra yeni mum geldi, dolum gelmedi → dolum bundan sonra olacak: bekleyen tümüyle dolumdan önce
        if (r.bekleyen) yolaIsle(r, r.bekleyen)
        r.bekleyen = null
        const { openTime, closeTime, open, high, low, close } = m
        if (siradakiOlay(r) <= closeTime) r.bekleyen = { openTime, closeTime, open, high, low, close }
        else yolaIsle(r, m)
        continue
      }
      if (m.openTime < siradakiOlay(r)) {
        isaretle(r, m.open) // olay beklemeyen örnek: yol fiyatı
        continue
      }
      // olay: bekleyen mum dolum anını içeriyorsa yola katılmaz, içermiyorsa önce işlenir
      if (r.bekleyen && m.openTime > r.bekleyen.closeTime) yolaIsle(r, r.bekleyen)
      r.bekleyen = null
      const kaynak = (m as FiyatOrnegi).kaynak
      // tek kural: sıradaki olayın plan saati (`siradakiOlay`) — parçalar, sonra bitiş
      while (r.B.fills.length < r.n && m.openTime >= siradakiOlay(r)) {
        yeni.push(parcaAl(r, m.open, m.openTime, kaynak))
        isaretle(r, m.open)
      }
      if (r.B.fills.length === r.n && m.openTime >= siradakiOlay(r)) {
        isaretle(r, m.open)
        const sonuc = sonucla(r, m.open, m.openTime, kaynak, sayiSabiti(sabitler, 'BERABERE'))
        return {
          durum: 'KAPANDI', durumVerisi: r, netP1x: sonuc.netP1x, sonuc: sonuc as unknown as Record<string, unknown>,
          dolumlar: r.pick === 'spread' ? yeni.map(dolum) : [],
        }
      }
    }
    return { durum: 'ACIK', durumVerisi: r, dolumlar: r.pick === 'spread' ? yeni.map(dolum) : [] }
  },

  kararVer(_sabitler, tur, karar, _canli, simdiMs): KalipAdimi<ZamanaYaymaDurumu> {
    if (p14KipiMi(_sabitler)) return p14Kalibi.kararVer(_sabitler, tur as never, karar, _canli, simdiMs) as never // K3: kip dağıtımı
    const k = ZamanaYaymaTurIciKarariSemasi.safeParse(karar)
    if (!k.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid decision')
    const r = tur.durumVerisi
    if (simdiMs >= r.endAt) throw new TrainHatasi('WINDOW_CLOSED', 'Plan time is over; the scorecard is coming', { planBitisMs: r.endAt })
    return {
      durum: 'VOID', dolumlar: [], durumVerisi: r,
      sonuc: { void: 'BIRAKILDI', birakmaMs: simdiMs, parca: r.B.fills.length, toplamParca: r.n },
    }
  },

  /** K3 · KARAR 140 (P14-PLAN §6 S3): yalnız P14 kipinde adım VOID; P06'da null (motor bütün turu VOID eder, bugünkü gibi). */
  kismiVoid: (sabitler, tur, neden, ayrinti) => (p14KipiMi(sabitler) ? (p14Kalibi.kismiVoid(sabitler, tur as never, neden, ayrinti) as never) : null),
}

// ─── UÇ İŞLEYİCİSİ (POST /sefer/:id/tur · POST /tur/:id/karar; mount TS-1) ──

/** Motorun işleyiciye gereken yüzü: `BellekTurMotoru` (test ikizi) ya da TS-1 DB servisi. */
export interface TurMotoru<T> {
  turAc(g: { seferId: string; kalip: typeof ZAMANA_YAYMA; karar: unknown; canli: CanliFiyat | null; idemKey: string; oyuncuKarari: boolean }): T
  kararVer(turId: string, karar: unknown, canli: CanliFiyat | null): T
}

/** POST /sefer/:id/tur — zarf `TurAcGovdesiSemasi`, karar kalıbın Zod'u (motor `dogrula`yı çağırır). Plan oyuncunundur. */
export function zamanaYaymaTurAc<T>(motor: TurMotoru<T>, g: { seferId: string; govde: unknown; canli: CanliFiyat | null; idemKey: string }): T {
  const z0 = TurAcGovdesiSemasi.safeParse(g.govde)
  if (!z0.success || z0.data.kalip !== ZAMANA_YAYMA) throw new TrainHatasi('INVALID_DECISION', 'Invalid body')
  return motor.turAc({ seferId: g.seferId, kalip: ZAMANA_YAYMA, karar: z0.data.karar, canli: g.canli, idemKey: g.idemKey, oyuncuKarari: true })
}

/** POST /tur/:id/karar — zarf `KararGovdesiSemasi`; yalnız `{eylem:'birak'}`. */
export function zamanaYaymaKararVer<T>(motor: TurMotoru<T>, g: { turId: string; govde: unknown; canli: CanliFiyat | null }): T {
  const z0 = KararGovdesiSemasi.safeParse(g.govde)
  if (!z0.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid body')
  return motor.kararVer(g.turId, z0.data.karar, g.canli)
}


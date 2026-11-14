/**
 * TRAIN · P18 `akis` okuyucuları (S-P18-2) — P16 `p16.okuma.ts` emsali: kalıp kendi okuyucularını alır (test taklidi, motor diff 0).
 *
 * - `canli`: kartın KENDİ sembolünün taze canlı fiyatı. Motorun tazelik okumasıyla aynı kaynak ve sınır (Redis `market:ticks`
 *   1s tiki · `canliTazeMi` · `strike.fiyat.ts › TAZE_MS`). Turun sembolü ilk kartın sembolüdür; P18 kartları üç sembolde gezer,
 *   bu yüzden motorun tur sembolüyle okuduğu canlı kullanılmaz (plan §3 «Çağrı» · «Seçim» · «Süre dolumu»).
 * - `fark`: kline alan 9'lu kapanmış mumlar (S-P18-M `farkOkuyucu`, önbellekli; `sonHazirMumMs` süzgeci).
 * - `akisPiyasa`: sembol başına kapanış başına BİR okuma (son `PIYASA_PENCERESI` pencerenin hükmü + oluşan pencerenin ATR'si);
 *   Binance yükü oyuncu sayısından bağımsız (plan §3 «Yük ve risk»). Hüküm gizliliği burada DEĞİL, çağıranda (sefere göre).
 */
import { TAZE_MS } from '../sk-onboarding/strike.fiyat'
import { redisCanliFiyat } from './canli.fiyat'
import { canliTazeMi, type CanliFiyat } from './kalip.arayuz'
import { akisAtr, akisPencereHukmu, type AkisOkumaKodu, type AkisSabitleri } from './kalip/akis'
import { farkOkuyucu, olusanOkuyucu, sonHazirMumMs, type FarkMumu, type FarkOkuyucu, type OlusanOkuyucu } from './mum.service'

export interface AkisOkuyuculari {
  canli(sembol: string, simdiMs: number): Promise<CanliFiyat | null>
  fark(sembol: string, aralik: string, basMs: number, n: number, simdiMs: number): Promise<FarkMumu[] | null>
  /** Y1-a: `simdiMs`i içeren OLUŞAN mum (kısmi, gerçek). Yalnız nöbetin `olusan` noktası okur; kart ölçüsü okumaz. Yoksa `olusan` null. */
  olusan?(sembol: string, aralik: string, simdiMs: number): Promise<FarkMumu | null>
}

export function varsayilanAkisOkuyuculari(): AkisOkuyuculari {
  const kaynak = redisCanliFiyat()
  let f: FarkOkuyucu | undefined
  let ol: OlusanOkuyucu | undefined
  return {
    async canli(sembol, simdiMs) {
      const c = await kaynak.son(sembol, simdiMs).catch(() => null)
      return canliTazeMi(c, simdiMs, TAZE_MS) ? c : null
    },
    fark: (sembol, aralik, basMs, n, simdiMs) => (f ??= farkOkuyucu()).oku(sembol, aralik, basMs, n, simdiMs),
    olusan: (sembol, aralik, simdiMs) => (ol ??= olusanOkuyucu()).oku(sembol, aralik, simdiMs),
  }
}

/**
 * Y1-a · nöbet şeridinin oluşan noktası (saf). Değer = oluşan mumun penceresinde, oluşandan ÖNCEKİ kapanmış dakikaların
 * `alınan − satılan` toplamı + oluşanın kısmi farkı — şeritle aynı tanım ve aynı toplama sırası (pencere başında 0).
 * Pencerenin oluşandan önceki dakikalarından biri kapanmışlar arasında yoksa (borsa deliği ya da kapanıştan sonraki
 * `MUM_GECIKME_MS` 5 sn'si) nokta null: eksik toplamla nokta çizilmez.
 */
export function akisOlusanNoktasi(
  c: Pick<AkisSabitleri, 'winMs' | 'iv1Ms'>,
  kapanmis: readonly FarkMumu[],
  olusan: FarkMumu | null,
): { dakikaMs: number; birikimli: number } | null {
  if (!olusan) return null
  const W = olusan.acilisMs - (olusan.acilisMs % c.winMs)
  const bul = new Map(kapanmis.map((m) => [m.acilisMs, m]))
  let toplam = 0
  for (let t = W; t < olusan.acilisMs; t += c.iv1Ms) {
    const m = bul.get(t)
    if (!m) return null
    const a = Number(m.takerAlis)
    toplam += a - (Number(m.hacim) - a)
  }
  const a = Number(olusan.takerAlis)
  toplam += a - (Number(olusan.hacim) - a)
  return Number.isFinite(toplam) ? { dakikaMs: olusan.acilisMs, birikimli: toplam } : null
}

/** X223 · oluşan pencerenin canlı ölçüsü (pilot `liveWin`): taban birim hacimler + `dX` · `pX` (ATR yoksa `pX` null). */
export type AkisOlusanPenceresi = { W: number; dX: number; pX: number | null; alinan: number; satilan: number; hacim: number }

/**
 * X223 · nöbetin oluşan pencere ölçüsü (saf; pilot `liveWin` P18-T095 :764). Pencere [W, şimdi]: W'den oluşan dakikaya kadar
 * kapanmış dakikalar + oluşan dakikanın kısmi mumu (oluşan DAHİL). `alinan` = Σ takerAlis · `satilan` = Σ (hacim − takerAlis) ·
 * `hacim` = alınan + satılan (KARAR 158; pilot `akisOlc.v`) · `dX` = (alınan − satılan) ÷ hacim, hacim 0 ise 0 · `pX` = (oluşanın kapanışı − pencerenin ilk açılışı) ÷ `atr`.
 * Oluşan mum yoksa, pencerenin oluşandan önceki bir dakikası kapanmışlar arasında yoksa (delik / kapanış sonrası 5 sn) ya da
 * veri tutarsızsa (negatif hacim, sonlu olmayan) null — eksik toplamla değer yazılmaz («—»). `akisOlusanNoktasi` ile aynı kapı.
 */
export function akisOlusanPenceresi(
  c: Pick<AkisSabitleri, 'winMs' | 'iv1Ms'>,
  kapanmis: readonly FarkMumu[],
  olusan: FarkMumu | null,
  atr: number | null,
): AkisOlusanPenceresi | null {
  if (!olusan) return null
  const W = olusan.acilisMs - (olusan.acilisMs % c.winMs)
  const bul = new Map(kapanmis.map((m) => [m.acilisMs, m]))
  const dakikalar: FarkMumu[] = []
  for (let t = W; t < olusan.acilisMs; t += c.iv1Ms) {
    const m = bul.get(t)
    if (!m) return null
    dakikalar.push(m)
  }
  dakikalar.push(olusan)
  let alinan = 0
  let satilan = 0
  for (const m of dakikalar) {
    const a = Number(m.takerAlis)
    const s = Number(m.hacim) - a
    if (!(a >= 0) || !(s >= 0)) return null
    alinan += a
    satilan += s
  }
  const ilkO = Number(dakikalar[0]!.o)
  const sonC = Number(olusan.c)
  const v = alinan + satilan
  const dX = v > 0 ? (alinan - satilan) / v : 0
  const pX = atr != null && atr > 0 ? (sonC - ilkO) / atr : null
  if (![alinan, satilan, dX, ilkO, sonC].every(Number.isFinite) || (pX !== null && !Number.isFinite(pX))) return null
  return { W, dX, pX, alinan, satilan, hacim: v }
}

export type AkisPiyasaSatiri ={ W: number; sym: string; okuma: AkisOkumaKodu; dX: number; pX: number } | { W: number; sym: string; kesik: true }
export interface AkisPiyasaOkumasi {
  /** Son hazır (kapanmış + 5 sn) 15m pencerenin açılışı. */
  hazirW: number
  /** Eskiden yeniye son `PIYASA_PENCERESI` pencere (gizlilik süzgeci çağıranda). */
  satirlar: AkisPiyasaSatiri[]
  /** Hazır pencereden sonraki (oluşan) pencerenin ATR'si — nöbetin aralık birimi; okunamazsa null. */
  atr: number | null
}

const PIYASA_MEMO_TAVANI = 12
const piyasaMemo = new Map<string, Promise<AkisPiyasaOkumasi | null>>()

/** Sembolün piyasa okuması (kapanış başına bir kez; null bellekte kalmaz → sonraki istek yeniden dener). */
export function akisPiyasa(c: AkisSabitleri, o: Pick<AkisOkuyuculari, 'fark'>, sym: string, simdiMs: number): Promise<AkisPiyasaOkumasi | null> {
  const hazirW = sonHazirMumMs(c.aralik, simdiMs)
  const anahtar = `${sym}|${hazirW}|${c.piyasaPenceresi}|${c.atrLook}`
  const var_ = piyasaMemo.get(anahtar)
  if (var_) return var_
  const n = c.piyasaPenceresi + c.atrLook
  const p = o.fark(sym, c.aralik, hazirW - (n - 1) * c.winMs, n, simdiMs).then((m) => {
    if (!m) return null
    const bul = new Map(m.map((x) => [x.acilisMs, x]))
    const satirlar: AkisPiyasaSatiri[] = []
    for (let W = hazirW - (c.piyasaPenceresi - 1) * c.winMs; W <= hazirW; W += c.winMs) {
      const mum = bul.get(W)
      const h = mum ? akisPencereHukmu(c, mum, akisAtr(c, m, W)) : null
      satirlar.push(h ? { W, sym, ...h } : { W, sym, kesik: true })
    }
    return { hazirW, satirlar, atr: akisAtr(c, m, hazirW + c.winMs) }
  }).catch(() => null)
  piyasaMemo.set(anahtar, p)
  void p.then((r) => { if (!r) piyasaMemo.delete(anahtar) })
  while (piyasaMemo.size > PIYASA_MEMO_TAVANI) piyasaMemo.delete(piyasaMemo.keys().next().value!)
  return p
}

/** Test: memo boşalt. */
export function akisPiyasaMemoSifirla(): void {
  piyasaMemo.clear()
}

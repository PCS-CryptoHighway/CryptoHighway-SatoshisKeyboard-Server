/**
 * S-P18-2 · `akis` saf ölçü (P18-PLAN §3 «Kural» · pilot P18-T095 measureWin :494 · readOf :502 · lazy :747 · bandOf :752), DB'siz.
 * Vektör bağı (K4, C-P18 kline vektörü) ayrı dosyada, C-P18 inince. Burada: eşik sınırları, v = 0, delik, açılış penceresi
 * (DUE_MS 10 sn sınırı), hüküm gizliliği, tembel eşitlik sırası, sabit denetimi.
 */
import {
  akisAcilisPenceresi,
  akisAtr,
  akisBant,
  akisHukumAcikMi,
  akisOkuma,
  akisOlc,
  akisSabitleri,
  akisTembel,
  type AkisSabitleri,
} from '../../src/features/sk-train/kalip/akis'
import type { FarkMumu } from '../../src/features/sk-train/mum.service'

const WIN = 900_000
const M1 = 60_000
const W = 1_793_836_800_000
/** Plan §3 «Ders sabitleri» (p18.json C-P18'de; burada aynı değerlerle elle). */
const S: Record<string, { deger: number | string; kaynakIzi: string }> = Object.fromEntries(
  Object.entries({
    IV: '15m', WIN_MS: 900000, IV1: '1m', ATR_N: 14, ATR_LOOK: 100, D_FLAT: 0.1, P_FLAT: 0.3, CALL_S: 60, ROUND: 6, DUE_MS: 10000,
    TRY_MAX: 10, RETRY_MS: 30000, TRY_MS: 300000, SYMS: 'BTCUSDT,ETHUSDT,SOLUSDT', READS: 'H,A,D,B', TEMBEL_SIRASI: 'H,A,D,B', PIYASA_PENCERESI: 672,
  }).map(([k, v]) => [k, { deger: v, kaynakIzi: 'TS000000' }]),
)
const C: AkisSabitleri = akisSabitleri(S)
const mum = (acilisMs: number, o: number, c: number, hacim: number, takerAlis: number, h = Math.max(o, c) + 1, l = Math.min(o, c) - 1): FarkMumu =>
  ({ acilisMs, o: String(o), h: String(h), l: String(l), c: String(c), hacim: String(hacim), takerAlis: String(takerAlis) })
/** ATR_LOOK ardışık 15m mum, her biri aralık 10 (h − l), kapanış = açılış → TR = 10 → Wilder ATR = 10. */
const gecmis = (n = 100, son = W - WIN) => Array.from({ length: n }, (_, i) => mum(son - (n - 1 - i) * WIN, 100, 100, 1, 0.5, 105, 95))
const dakikalar = (adimlar: Array<[number, number]>) => adimlar.map(([v, tb], i) => mum(W + i * M1, 100, 100, v, tb))

describe('S-P18-2 · akis saf ölçü', () => {
  it('sabitler: plan değerleri okunur; eksik/bozuk → RangeError', () => {
    expect([C.winMs, C.iv1Ms, C.atrN, C.atrLook, C.dFlat, C.pFlat, C.kararMs, C.tur, C.dueMs, C.tryMax, C.retryMs, C.tryMs, C.piyasaPenceresi]).toEqual([900000, 60000, 14, 100, 0.1, 0.3, 60000, 6, 10000, 10, 30000, 300000, 672])
    expect([C.semboller, C.okumalar, C.tembelSirasi]).toEqual([['BTCUSDT', 'ETHUSDT', 'SOLUSDT'], ['H', 'A', 'D', 'B'], ['H', 'A', 'D', 'B']])
    for (const [ad, deger] of [['IV', '5m'], ['WIN_MS', 600000], ['D_FLAT', 0], ['P_FLAT', 1.2], ['READS', 'H,A,D'], ['TEMBEL_SIRASI', 'H,A,A,B'], ['SYMS', 'btc'], ['ATR_LOOK', 14]] as const)
      expect(() => akisSabitleri({ ...S, [ad]: { deger, kaynakIzi: 'TS000000' } })).toThrow(RangeError)
    const { DUE_MS: _x, ...eksik } = S
    expect(() => akisSabitleri(eksik)).toThrow(RangeError)
  })

  it('okuma (pilot readOf): eşik dahil (≥) — |dX| = 0,10 itiştir, |pX| = 0,30 hareket; dört okuma ve DENGE', () => {
    expect(akisOkuma(C, 0.3, 0.1)).toBe('H') // tam sınırda: itiş ↑ · fiyat ↑
    expect(akisOkuma(C, -0.3, -0.1)).toBe('H')
    expect(akisOkuma(C, 0.29999, 0.1)).toBe('A') // fiyat yatay
    expect(akisOkuma(C, -0.3, 0.1)).toBe('D') // fiyat itişin tersine
    expect(akisOkuma(C, 5, 0.09999)).toBe('B') // itiş yok → fiyat ne yaparsa yapsın DENGE
    expect(akisOkuma(C, 0, 0)).toBe('B')
  })

  it('ATR (pilot atrFor): son mum W − WIN, 100 ardışık; eksik / delik / kayık → null', () => {
    expect(akisAtr(C, gecmis(), W)).toBeCloseTo(10, 12)
    expect(akisAtr(C, gecmis(99), W)).toBeNull()
    expect(akisAtr(C, gecmis(100, W - 2 * WIN), W)).toBeNull() // son kapanmış mum W − WIN değil
    const delikli = gecmis(); delikli.splice(50, 1)
    expect(akisAtr(C, [mum(W - 101 * WIN, 100, 100, 1, 0.5, 105, 95), ...delikli], W)).toBeNull()
    expect(akisAtr(C, [...gecmis(), mum(W, 100, 100, 1, 0.5)], W)).toBeCloseTo(10, 12) // W ve sonrası ATR'ye girmez
  })

  it('ölçü (pilot measureWin): dX = (alınan − satılan)/v · pX = (c − o)/ATR · şerit Σ(2·tb − v) pencere başında 0\'dan', () => {
    const k1 = dakikalar(Array.from({ length: 15 }, (_, i) => [10, i < 5 ? 8 : 4] as [number, number]))
    const ol = akisOlc(C, W, mum(W, 100, 103, 150, 80), k1, 10)!
    expect([ol.v, ol.tb, ol.alinan, ol.satilan, ol.atr]).toEqual([150, 80, 80, 70, 10])
    expect(ol.dX).toBeCloseTo(10 / 150, 15)
    expect(ol.pX).toBeCloseTo(0.3, 15)
    expect(ol.okuma).toBe('B') // |dX| 0,067 < 0,10 → itiş yok
    expect(ol.seri).toHaveLength(15)
    expect(ol.seri.slice(0, 6).map((x) => x.birikimli)).toEqual([6, 12, 18, 24, 30, 28])
    expect(ol.seri[0]!.dakikaMs).toBe(W)
    expect(akisBant(C, ol)).toEqual({ fiyatAlt: 97, fiyatUst: 103, farkAlt: -15, farkUst: 15 })
  })

  it('ölçü yok (ATMAZ): v = 0 (pilot: işlem yoksa ölçü null, kart bekler) · 1m 14 · 1m kayık · ATR null · 15m başka W · tb > v', () => {
    const k1 = dakikalar(Array.from({ length: 15 }, () => [0, 0] as [number, number]))
    expect(akisOlc(C, W, mum(W, 100, 100, 0, 0), k1, 10)).toBeNull()
    const iyi = dakikalar(Array.from({ length: 15 }, () => [10, 5] as [number, number]))
    expect(akisOlc(C, W, mum(W, 100, 101, 150, 75), iyi, 10)).not.toBeNull()
    expect(akisOlc(C, W, mum(W, 100, 101, 150, 75), iyi.slice(0, 14), 10)).toBeNull()
    expect(akisOlc(C, W, mum(W, 100, 101, 150, 75), [...iyi.slice(0, 14), mum(W + 15 * M1, 100, 100, 10, 5)], 10)).toBeNull()
    expect(akisOlc(C, W, mum(W, 100, 101, 150, 75), iyi, null)).toBeNull()
    expect(akisOlc(C, W, mum(W + WIN, 100, 101, 150, 75), iyi, 10)).toBeNull()
    expect(akisOlc(C, W, mum(W, 100, 101, 150, 151), iyi, 10)).toBeNull()
    expect(akisOlc(C, W, null, iyi, 10)).toBeNull()
  })

  it('açılış penceresi (d1 E2): kapanış + 10 sn dahil yeni kapanan, 10,001 sn sonra oluşan pencere; 9,9 / 10,1 sn sınırı', () => {
    expect(akisAcilisPenceresi(C, W + WIN + 9_900)).toEqual({ W, kapandi: true })
    expect(akisAcilisPenceresi(C, W + WIN + 10_000)).toEqual({ W, kapandi: true })
    expect(akisAcilisPenceresi(C, W + WIN + 10_100)).toEqual({ W: W + WIN, kapandi: false })
    expect(akisAcilisPenceresi(C, W + 7 * M1)).toEqual({ W, kapandi: false }) // pencere sürüyor
    expect(akisAcilisPenceresi(C, W)).toEqual({ W: W - WIN, kapandi: true }) // tam sınır anı: biten pencere
  })

  it('hüküm gizliliği (d1 E2 + K4): kapanış + DUE_MS öncesi kapalı; W\'nin etkin kartı varken kapalı (sembolden bağımsız)', () => {
    const bos = new Set<number>()
    expect(akisHukumAcikMi(C, W, W + WIN + 9_999, bos)).toBe(false)
    expect(akisHukumAcikMi(C, W, W + WIN + 10_000, bos)).toBe(true)
    expect(akisHukumAcikMi(C, W, W + WIN + 60_000, new Set([W]))).toBe(false)
    expect(akisHukumAcikMi(C, W, W + WIN + 60_000, new Set([W + WIN]))).toBe(true)
  })

  it('tembel (pilot lazy): en sık okuma, eşitlikte H → A → D → B; boşta null; kazandı katı (h = tembel → hayır)', () => {
    expect(akisTembel(C, [])).toBeNull()
    expect(akisTembel(C, ['D', 'D', 'A', 'A', 'B', 'H'])).toEqual({ okuma: 'A', isabet: 2 }) // A = D eşit → A önce
    expect(akisTembel(C, ['B', 'B', 'B', 'H', 'H', 'H'])).toEqual({ okuma: 'H', isabet: 3 })
    expect(akisTembel(C, ['B', 'D', 'D', 'B', 'B', 'A'])).toEqual({ okuma: 'B', isabet: 3 })
    expect(akisTembel({ tembelSirasi: ['B', 'D', 'A', 'H'] }, ['H', 'B'])).toEqual({ okuma: 'B', isabet: 1 })
  })
})

/**
 * X220 · P18 akış ara karnesi: sefer AÇIKKEN tur `kazandi` null (X209 kalıbı)
 *
 * Kusur: tur karnesi sefer açıkken de `akisTurKarnesi`'nin `kazandi`ını taşıyordu → tembel okuma oluşunca dolu → istemciler
 * tur bitmeden «ROUND WON: NO» çiziyordu. Önce ölçüldü (KARAR 149): iOS `SKP18Karnesi.swift:80` (`if let`), web
 * `FlowParts.tsx:124` ve RN `P18Parcalar.tsx:180` (`!= null`) null'da satırı hiç çizmez.
 */
import { akisEkiKur } from '../../src/features/sk-train/kalip.kayit'
import { AkisKarnesiSemasi } from '../../src/features/sk-train/train.schema'

const S: Record<string, { deger: number | string; kaynakIzi: string }> = Object.fromEntries(
  Object.entries({
    IV: '15m', WIN_MS: 900000, IV1: '1m', ATR_N: 14, ATR_LOOK: 100, D_FLAT: 0.1, P_FLAT: 0.3, CALL_S: 60, ROUND: 6, DUE_MS: 10000,
    TRY_MAX: 10, RETRY_MS: 30000, TRY_MS: 300000, SYMS: 'BTCUSDT,ETHUSDT,SOLUSDT', READS: 'H,A,D,B', TEMBEL_SIRASI: 'H,A,D,B', PIYASA_PENCERESI: 672,
  }).map(([k, v]) => [k, { deger: v, kaynakIzi: 'TS000000' }]),
)

/** Kilitli (sayılan) kart: piyasa okuması `okuma`, oyuncu seçimi `secim`. */
const kart = (n: number, okuma: string, secim: string) => ({
  n, sym: 'BTCUSDT', W: n * 900_000, acilisMs: n * 900_000, durum: 'KILITLI', ol: { okuma, dX: 0, pX: 0, alinan: '1', satilan: '1', atr: 1, seri: [] },
  sonKararMs: null, deneme: 1, ilkDenemeMs: null, sonDenemeMs: null, secim, kilitMs: n, isabet: okuma === secim, voidNeden: null, bitisMs: null,
  etkin: false, anahtar: null, secimAnahtari: null,
})

describe('X220 · P18 ara karne', () => {
  // Üç sayılan kart: piyasa hep H → tembel H · 3; oyuncu 1 isabet → saf karne `kazandi` false doldurur.
  const turlar = [{ sonuc: { kartKayitlari: [kart(1, 'H', 'H'), kart(2, 'H', 'A'), kart(3, 'H', 'D')] } }]
  const ek = akisEkiKur({} as never)

  it('sefer AÇIKKEN tur kazandi null; sayaçlar ve «tur bitmedi» cümlesi aynen; şema geçer', () => {
    const k = AkisKarnesiSemasi.parse(ek.karne!(S, { durum: 'ACIK', turlar, dersTurlari: turlar } as never))
    expect(k.tur.kazandi).toBeNull()
    expect([k.tur.sayilan, k.tur.isabet, k.tur.tembel]).toEqual([3, 1, { okuma: 'H', isabet: 3 }])
    expect(k.tur.cumle?.map((x) => x.anahtar)).toEqual(['turBitmedi'])
    expect(k.ders.kazandi).toBe(false) // ders karnesi (seferler arası) bu işin kapsamı dışında: değişmedi
  })

  it('biten seferde (BITTI · IFLAS) tur kazandi dolu (SURESI_DOLDU dalı değişmedi; süre sabitleri ister)', () => {
    for (const durum of ['BITTI', 'IFLAS'] as const) {
      expect([durum, ek.karne!(S, { durum, turlar, dersTurlari: turlar } as never)!.tur]).toEqual([durum, expect.objectContaining({ kazandi: false })])
    }
  })
})

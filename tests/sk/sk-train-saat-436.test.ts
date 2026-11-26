/**
 * #436 yol 1 (alfa kararı, denetci-3 RET sonrası) — DB'siz.
 *
 * Train DUVAR saatinde yaşar: karar penceresi borsa tik/mum zamanından doğar (`cagri.ts:334` · `itki.ts:264` ·
 * `akis.ts:323`), canlı tazelik ve defter yaşı da borsa damgasıyla kıyaslanır. Sunum ofseti Train'e girmez;
 * `/sk/time` ofseti `saatOfsetMs` alanıyla AÇIKÇA verir, istemci duvar saatini `epochMs − saatOfsetMs` ile bulur.
 *
 *  (a) `/sk/time` (`sunucuZamani`): `saatOfsetMs` = ofset · `epochMs − saatOfsetMs` = duvar saati · iso = epochMs.
 *  (b) Ofset ±X iken taze tikle tur başlar (MARKET_OFFLINE yok) — üretim saati `varsayilanOrtam().saat` ile.
 *  (c) Ofset ±X iken 409 sınırı duvar saatine göre: bitiş − 1 kabul, bitiş ms'si 409 (P03 motor üstünden).
 *  (d) P03 · P16 · P18 karar kapıları tek biçim: bitiş ms'sinde KAPALI (`>=`).
 *  (e) Üretimde `saatOfsetMs` 0, `epochMs` = duvar saati.
 */
import { BellekTurMotoru, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import { P03_SABITLERI, cagriKalibi } from '../../src/features/sk-train/kalip/cagri'
import { itkiKalibi } from '../../src/features/sk-train/kalip/itki'
import { akisSec, type AkisTurDurumu } from '../../src/features/sk-train/kalip/akis'
import { varsayilanOrtam } from '../../src/features/sk-train/tur.service'
import { sunucuZamani } from '../../src/features/sk/sk.service'
import { sunumSaatOfsetiMs, sunumSaatiniKur } from '../../src/features/sk-sunum/sunum.saat'

const IV = 15 * 60_000
const KIRILIM = Math.floor(Date.UTC(2026, 10, 26, 12, 0, 0) / IV) * IV
const T = KIRILIM + 10_000 // duvar saati: kırılım mumunun 10. saniyesi
const SON = T + 60_000 // P03 son karar anı = tik + CALL_S (kırılım mumu kapanışından önce)
const HAFTA = 7 * 86_400_000 + 1_234
const SAAT = -3_600_000
const OFSETLER: [string, number][] = [['0', 0], ['+1 hafta', HAFTA], ['−1 saat', SAAT]]

const S = P03_SABITLERI as unknown as DersSabitleri
const KARAR = { sembol: 'BTCUSDT', yon: 1, kirilimMumMs: KIRILIM, aralikSonMumMs: KIRILIM - IV, ust: 101, alt: 99, seviye: 101, ortHacim: 1 }
const tik = () => ({ sembol: 'BTCUSDT', fiyat: 101.5, zamanMs: Date.now() }) // borsa tiki: duvar saati

/** Üretim saatiyle (`varsayilanOrtam`) kurulmuş bellek motoru + açık sefer. */
function motor() {
  const o = varsayilanOrtam()
  const m = new BellekTurMotoru({ saat: o.saat, tazeMs: o.tazeMs, kaliplar: [cagriKalibi] })
  const s = m.seferAc({ userId: 'u436', dersId: 'P03', icerikSurumu: 1, baslangicP1x: 0, hedefTur: null, sabitler: S })
  return { m, s }
}
const kod = (f: () => unknown): string => {
  try {
    f()
    return 'ACIK'
  } catch (e) {
    return String((e as { kod?: string; code?: string }).kod ?? (e as { code?: string }).code ?? (e as Error).message)
  }
}

const ORIJINAL_ORTAM = process.env.NODE_ENV
beforeEach(() => {
  jest.useFakeTimers({ now: T })
  process.env.NODE_ENV = 'test'
  sunumSaatiniKur(0)
})
afterEach(() => {
  process.env.NODE_ENV = 'test'
  sunumSaatiniKur(0)
  process.env.NODE_ENV = ORIJINAL_ORTAM
  jest.useRealTimers()
})

describe('#436 yol 1 · Train duvar saatinde, /sk/time ofseti açık verir', () => {
  it.each(OFSETLER)('(a) ofset %s: /sk/time saatOfsetMs = ofset · epochMs − saatOfsetMs = duvar saati', (_ad, x) => {
    sunumSaatiniKur(x)
    const t = sunucuZamani()
    expect(Object.keys(t).sort()).toEqual(['epochMs', 'iso', 'saatOfsetMs'])
    expect([t.saatOfsetMs, t.epochMs, t.epochMs - t.saatOfsetMs, Date.parse(t.iso)]).toEqual([x, T + x, T, T + x])
  })

  it.each(OFSETLER)('(b)(c) ofset %s: taze tikle tur başlar; 409 sınırı duvar saatinde (bitiş − 1 kabul, bitiş 409)', (_ad, x) => {
    sunumSaatiniKur(x)
    expect(varsayilanOrtam().saat()).toBe(T) // Train saati ofsetsiz
    const { m, s } = motor()
    const tur = m.turAc({ seferId: s.id, kalip: 'cagri', karar: KARAR, canli: tik(), idemKey: `ac-${x}`, oyuncuKarari: false })
    expect([tur.durum, (tur.durumVerisi as { sonKararMs: number }).sonKararMs]).toEqual(['BEKLIYOR', SON])

    const ikinci = m.turAc({ seferId: m.seferAc({ userId: 'u436b', dersId: 'P03', icerikSurumu: 1, baslangicP1x: 0, hedefTur: null, sabitler: S }).id, kalip: 'cagri', karar: KARAR, canli: tik(), idemKey: `ac2-${x}`, oyuncuKarari: false })
    jest.setSystemTime(SON - 1)
    expect(kod(() => m.kararVer(tur.id, { secim: 'GEC' }, tik()))).toBe('ACIK')
    jest.setSystemTime(SON)
    expect(kod(() => m.kararVer(ikinci.id, { secim: 'GEC' }, tik()))).toBe('WINDOW_CLOSED')
  })

  it.each([
    ['P03 cagri', (n: number) => cagriKalibi.kararVer!(S, { durum: 'BEKLIYOR', durumVerisi: { secim: null, sonKararMs: SON } } as never, { secim: 'GEC' }, null, n)],
    ['P16 itki', (n: number) => itkiKalibi.kararVer!({} as DersSabitleri, { durum: 'BEKLIYOR', durumVerisi: { secim: null, sonKararMs: SON } } as never, { yol: 'DOGRUDAN' }, null, n)],
    ['P18 akis', (n: number) => akisSec({ okumalar: ['H', 'A', 'D', 'B'] }, { kartlar: [{ n: 1, durum: 'CAGRI', sonKararMs: SON, ol: { okuma: 'H', seri: [] } }] } as unknown as AkisTurDurumu, 'H', n)],
  ] as [string, (n: number) => unknown][])('(d) %s: bitiş − 1 kabul · bitiş ms\'si 409 WINDOW_CLOSED', (_ad, kapi) => {
    expect([kod(() => kapi(SON - 1)), kod(() => kapi(SON))]).toEqual(['ACIK', 'WINDOW_CLOSED'])
  })

  it('(e) üretimde saatOfsetMs 0 (bellekte değer olsa bile), epochMs = duvar saati', () => {
    sunumSaatiniKur(HAFTA)
    process.env.NODE_ENV = 'production'
    expect(sunumSaatOfsetiMs()).toBe(0)
    const t = sunucuZamani()
    expect([t.saatOfsetMs, t.epochMs, varsayilanOrtam().saat()]).toEqual([0, T, T])
  })
})

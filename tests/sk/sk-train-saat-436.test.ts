/**
 * #436 · tek oyun saati (alfa yol a) — DB'siz.
 *
 *  (a) `sunucuZamaniMs()` = duvar saati + sunum ofseti; `/sk/time` (`sunucuZamani`) ve Train varsayılan ortamı
 *      (`varsayilanOrtam().saat`) AYNI fonksiyonu okur.
 *  (b) P03 `cagri` · P16 `itki` · P18 `akis` karar penceresi tek biçim: süre bittiği ms'de KAPALI
 *      (`simdi >= sonKararMs` → 409 WINDOW_CLOSED), bitiş − 1 kabul.
 *  (c) Ofset +X iken 409 sınırı duvar saatinde X kadar ÖNE kayar (kart 0:00 dediği an sunucu da kapatır).
 *  (d) Üretimde ofset okunmaz (0) → saat `Date.now()` ile birebir, sınır kaymaz.
 */
import { P03_SABITLERI, cagriKalibi } from '../../src/features/sk-train/kalip/cagri'
import { itkiKalibi } from '../../src/features/sk-train/kalip/itki'
import { akisSec, type AkisTurDurumu } from '../../src/features/sk-train/kalip/akis'
import type { DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import { varsayilanOrtam } from '../../src/features/sk-train/tur.service'
import { sunucuZamani } from '../../src/features/sk/sk.service'
import { sunucuZamaniMs, sunumSaatOfsetiMs, sunumSaatiniKur } from '../../src/features/sk-sunum/sunum.saat'

const T = Date.UTC(2026, 10, 26, 12, 0, 0)
const SON = T + 60_000
const X = 7 * 86_400_000 + 1_234 // sunum ofseti: bir hafta + tek sayı (kayma ms'ye kadar)

type Kapi = (simdiMs: number) => unknown
const cagriKapisi: Kapi = (simdiMs) =>
  cagriKalibi.kararVer!(P03_SABITLERI as unknown as DersSabitleri, { durum: 'BEKLIYOR', durumVerisi: { secim: null, sonKararMs: SON } } as never, { secim: 'GEC' }, null, simdiMs)
const itkiKapisi: Kapi = (simdiMs) =>
  itkiKalibi.kararVer!({} as DersSabitleri, { durum: 'BEKLIYOR', durumVerisi: { secim: null, sonKararMs: SON } } as never, { yol: 'DOGRUDAN' }, null, simdiMs)
const akisKapisi: Kapi = (simdiMs) =>
  akisSec({ okumalar: ['H', 'A', 'D', 'B'] }, { kartlar: [{ n: 1, durum: 'CAGRI', sonKararMs: SON, ol: { okuma: 'H', seri: [] } }] } as unknown as AkisTurDurumu, 'H', simdiMs)
const KAPILAR: [string, Kapi][] = [['P03 cagri', cagriKapisi], ['P16 itki', itkiKapisi], ['P18 akis', akisKapisi]]

/** Duvar saatini `duvar`a koyup kapıyı ORTAK oyun saatiyle sorar → 'ACIK' ya da hata kodu. */
function sor(kapi: Kapi, duvar: number): string {
  jest.setSystemTime(duvar)
  try {
    kapi(sunucuZamaniMs())
    return 'ACIK'
  } catch (e) {
    const h = e as { code?: string; kod?: string; status?: number; message?: string }
    return `${h.code ?? h.kod ?? h.message}:${h.status ?? ''}`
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

describe('#436 · tek oyun saati', () => {
  it('(a) /sk/time ve Train varsayılan ortamı aynı saati okur', () => {
    sunumSaatiniKur(X)
    expect(varsayilanOrtam().saat).toBe(sunucuZamaniMs)
    expect([sunucuZamaniMs(), sunucuZamani().epochMs, varsayilanOrtam().saat()]).toEqual([T + X, T + X, T + X])
  })

  it.each(KAPILAR)('(b) %s: bitiş − 1 kabul · bitiş ms\'si 409 WINDOW_CLOSED (ofset 0)', (_ad, kapi) => {
    const [once, sinir] = [sor(kapi, SON - 1), sor(kapi, SON)]
    expect(once).toBe('ACIK')
    expect(sinir).toMatch(/WINDOW_CLOSED/)
  })

  it.each(KAPILAR)('(c) %s: ofset +X iken 409 sınırı duvar saatinde X kadar öne kayar', (_ad, kapi) => {
    sunumSaatiniKur(X)
    expect(sor(kapi, SON - X - 1)).toBe('ACIK')
    expect(sor(kapi, SON - X)).toMatch(/WINDOW_CLOSED/)
    expect(sor(kapi, SON - 1)).toMatch(/WINDOW_CLOSED/) // ofsetsiz saatle hâlâ açık olurdu: eski 1 hafta + 1,2 sn fark kapandı
  })

  it.each(KAPILAR)('(d) %s: üretimde ofset okunmaz → saat = Date.now(), sınır kaymaz', (_ad, kapi) => {
    sunumSaatiniKur(X) // bellekte değer olsa bile…
    process.env.NODE_ENV = 'production'
    expect(sunumSaatOfsetiMs()).toBe(0)
    jest.setSystemTime(T + 5)
    expect([sunucuZamaniMs(), sunucuZamani().epochMs, varsayilanOrtam().saat()]).toEqual([T + 5, T + 5, T + 5])
    expect(sor(kapi, SON - 1)).toBe('ACIK')
    expect(sor(kapi, SON)).toMatch(/WINDOW_CLOSED/)
  })
})

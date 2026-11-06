/**
 * S-P14-2a' — K4b dar istisnasının (`tools/nobet/sk_saf_kural_guard.py` › `K4B_ISTISNA`) dayanağı: P14 değerleme göstergesinin
 * `normCdf`i (pilot P14 `riskOf` :377-383, z → Φ) YALNIZ sunucunun okuduğu gerçek günlük kapanışlarla beslenir; kurgusal olay
 * fiyatlaması (prototip `lineYesCents`) değildir. İstisna şu üç şart tuttukça geçerlidir; biri bozulursa bu test kırmızı:
 *   1. `normCdf` yalnız `zamana-yayma-p14.ts`te, tanım + `degerlemePuani` içindeki tek çağrı (kapı da geçiş sayar).
 *   2. `degerlemePuani`/`p14Gostergesi` girdisi yalnız turun gün listesi (`r.gunler`/`d.gunler`) ya da `gunlukKapanislar(kapanmisMumlar)`;
 *      turun gün listesine yazan tek yol `gunEkle`: açılışta sunucunun doldurduğu `karar.gunler`, kampanyada günün son 1m MUMU.
 *   3. Davranış: istemci gün listesi gönderemez (strict) · açılış listesi `kapanmisMumlar`ın kapanmış, pozitif mumlarıdır ·
 *      fiyat örneği (tek fiyat) gün eklemez, yalnız gerçek 1m mum ekler.
 */
import fs from 'fs'
import path from 'path'

import type { Mum } from '../../src/features/market/klines.service'
import type { DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import { P14KarariSemasi, gunlukKapanislar, p14IstemciTurAc, p14Kalibi, type P14IcKarari } from '../../src/features/sk-train/kalip/zamana-yayma-p14'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any

const KOK = path.join(__dirname, '../..')
const DOSYA = 'src/features/sk-train/kalip/zamana-yayma-p14.ts'
const yorumsuz = (m: string) => m.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/.*$/gm, '')
function tsDosyalari(d: string): string[] {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tsDosyalari(path.join(d, e.name)) : e.name.endsWith('.ts') ? [path.join(d, e.name)] : []))
}
// `.rules.ts` saf kural dosyaları K4b'nin kendi kuralıyla serbest (prototip vektörü orada yaşar; kapı onları servis saymaz).
const KAYNAK = tsDosyalari(path.join(KOK, 'src')).filter((f) => !f.endsWith('.rules.ts')).map((f) => ({ yol: path.relative(KOK, f), kod: yorumsuz(fs.readFileSync(f, 'utf8')) }))
const gecenler = (re: RegExp) => KAYNAK.filter((d) => re.test(d.kod)).map((d) => d.yol)
const cagrilar = (ad: string) => KAYNAK.flatMap((d) => [...d.kod.matchAll(new RegExp(`(?<![\\w.]|function )${ad}\\(([^,)]*)`, 'g'))].map((m) => [d.yol, m[1]!.trim()]))

const s = (deger: string | number) => ({ deger, kaynakIzi: 'EPG8RZZC' })
const S: DersSabitleri = {
  FEE: s(0.001), SEMBOLLER: s('BTCUSDT,ETHUSDT,SOLUSDT'), TUTARLAR: s('1000,5000,10000'), ADIMLAR: s('7,14,30,60'), ARALIKLAR: s('1m,1h,1d'),
  CFG_SYM: s('BTCUSDT'), CFG_AMOUNT: s(5000), CFG_N: s(30), CFG_IV: s('1d'), BERABERE: s(0.001),
  GOSTERGE_PENCERE: s('60,1000'), ALIM_BOLGESI: s(25), HIZ_EGRISI: s('0:10,10:5,25:1'), YETIS_KAT: s(2), MIN_DOLUM: s(1), BASLANGICLAR: s('gentle,catch'),
}
const G = 864e5

describe("S-P14-2a' · K4b istisnası: normCdf yalnız gerçek günlük kapanışlarla", () => {
  it('1 · `normCdf` src içinde yalnız P14 dosyasında: tanım + `degerlemePuani` içindeki tek çağrı', () => {
    expect(gecenler(/\bnormCdf\b/)).toEqual([DOSYA])
    const kod = KAYNAK.find((d) => d.yol === DOSYA)!.kod
    expect(kod.match(/\bnormCdf\b/g)).toHaveLength(2)
    const govde = kod.slice(kod.indexOf('export function degerlemePuani('), kod.indexOf('export function hizPayi('))
    expect(govde.match(/\bnormCdf\(/g)).toHaveLength(1)
  })

  it('2 · girdi yolu: puan/gösterge yalnız turun gün listesinden ya da `gunlukKapanislar`dan; gün listesine yazan tek yol `gunEkle` (açılış listesi + 1m mum)', () => {
    for (const [yol, arg] of cagrilar('degerlemePuani')) expect([yol, arg]).toEqual([DOSYA, expect.stringMatching(/^(r\.gunler|gunler)$/)])
    for (const [, arg] of cagrilar('p14Gostergesi')) expect(arg).toMatch(/^(gunlukKapanislar\(.*|d\.gunler)$/)
    expect(cagrilar('gunEkle').map(([y]) => y).every((y) => y === DOSYA)).toBe(true)
    const kod = KAYNAK.find((d) => d.yol === DOSYA)!.kod
    expect(kod.match(/gunEkle\(r, [^)]*\)/g)).toEqual(['gunEkle(r, T, c, s.pencere.max)', 'gunEkle(r, m.closeTime, m.close, s.pencere.max)'])
    expect(kod).toMatch(/for \(const \[T, c\] of \[\.\.\.karar\.gunler\][^\n]*gunEkle\(r, T, c, s\.pencere\.max\)/)
    expect(kod).toMatch(/if \(kt === 'mum'\) \{\s*if \(gunSonuMu\(m\)\) gunEkle\(r, m\.closeTime, m\.close, s\.pencere\.max\)/)
    // turun gün listesine başka yazım yok (push/splice yalnız gunEkle gövdesinde)
    expect((kod.match(/\.gunler\.(push|splice|unshift)\(|\.gunler\s*=(?!=)/g) ?? []).length).toBe(2)
  })

  it('3a · istemci gün listesi gönderemez: oyuncu kararı `.strict()`', () => {
    const k = { sembol: 'BTCUSDT', tutar: 5000, adim: 7, aralik: '1d', baslangic: 'gentle', secim: 'flat' }
    expect(P14KarariSemasi.safeParse(k).success).toBe(true)
    expect(P14KarariSemasi.safeParse({ ...k, gunler: [[1, 2]] }).success).toBe(false)
  })

  it('3b · açılış listesi sunucunun `kapanmisMumlar` okuması: yalnız şimdiden önce kapanmış, pozitif kapanışlı mumlar', async () => {
    const simdi = 2_000 * G + 3_600_000
    const mumlar: Mum[] = Array.from({ length: 70 }, (_, i) => ({ openTime: (1_930 + i) * G, closeTime: (1_931 + i) * G - 1, open: 1, high: 1, low: 1, close: 100 + i, volume: 0 }))
    mumlar.push({ openTime: 2_000 * G, closeTime: 2_001 * G - 1, open: 1, high: 1, low: 1, close: 999, volume: 0 }) // henüz kapanmadı
    mumlar[5] = { ...mumlar[5]!, close: 0 } // bozuk
    const istenen: Array<[string, string, number]> = []
    const r = await p14IstemciTurAc({
      sabitler: S, simdiMs: simdi, karar: { sembol: 'BTCUSDT', tutar: 5000, adim: 7, aralik: '1d', baslangic: 'gentle', secim: 'flat' },
      kapanmisMumlar: async (sym, iv, n) => (istenen.push([sym, iv, n]), mumlar),
    })
    expect(istenen).toEqual([['BTCUSDT', '1d', 1000]])
    expect(r.karar.gunler).toEqual(gunlukKapanislar(mumlar, simdi))
    expect(r.karar.gunler).toHaveLength(69)
    expect(r.karar.gunler.every(([T, c]) => T < simdi && c > 0)).toBe(true)
  })

  it('3c · kampanyada gün yalnız gerçek 1m mumdan eklenir; günün son anındaki fiyat örneği gün eklemez', () => {
    const t0 = 1_000 * G + 12 * 3_600_000
    const gunler = Array.from({ length: 90 }, (_, i): [number, number] => [(910 + i) * G - 1, 100 + (i % 9)])
    const karar = p14Kalibi.dogrula(S, { sembol: 'BTCUSDT', tutar: 5000, adim: 7, aralik: '1d', baslangic: 'gentle', secim: 'flat', gunler }) as P14IcKarari
    const dv = p14Kalibi.ac(S, karar, { sembol: 'BTCUSDT', fiyat: 101, zamanMs: t0 }).durumVerisi
    const tur = (d: Herhangi) => ({ kalip: 'zamana-yayma', durum: 'ACIK', sembol: 'BTCUSDT', aralik: '1m', karar, durumVerisi: d, acilisMumMs: null, sonIslenenMumMs: null, dolumlar: [], oyuncuKarari: true }) as Herhangi
    const gunSonu = 1_001 * G - 1
    const ornek = { openTime: gunSonu, closeTime: gunSonu, open: 104, high: 104, low: 104, close: 104, volume: 0, kaynak: 'aggTrade:1' } as Mum
    const mum: Mum = { openTime: gunSonu - 59_999, closeTime: gunSonu, open: 104, high: 104, low: 104, close: 104, volume: 0 }
    expect(p14Kalibi.ilerlet(S, tur(dv), [ornek]).durumVerisi.gunler).toEqual(dv.gunler)
    expect(p14Kalibi.ilerlet(S, tur(dv), [mum]).durumVerisi.gunler).toEqual([...dv.gunler, [gunSonu, 104]])
  })
})

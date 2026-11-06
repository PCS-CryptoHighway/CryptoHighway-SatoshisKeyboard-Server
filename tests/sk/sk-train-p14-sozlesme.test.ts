/**
 * S-P14-1 (P14-PLAN §3 Uçlar · 544 I-P14 iskeleti) — P14 önizleme sözleşmesi + 17 `train:p14.*` sözü.
 *
 * - Gösterge DTO'su (`P14GostergeSemasi`): puan/pay 0–100, bölge pilot `band` ham değerleri, `.strict()`.
 * - P14 önizlemesi ayrı şema (`kip: 'p14'`); P06 önizleme şeması aynen (P06'nın cevabı `kip` taşımaz, P14'ünki P06 şemasına uymaz).
 * - i18n: 16 söz pilot P14 baytı, TR Onay 132 (+ 136) satırlarıyla aynı bayt; `p14.iskelet` yeni → onaysız defterde.
 */
import { createHash } from 'crypto'
import fs from 'fs'
import path from 'path'
import { P14GostergeSemasi, P14OnizlemeDtoSemasi, P14OnizlemeSorgusuSemasi, ZamanaYaymaOnizlemeDtoSemasi } from '../../src/features/sk-train/train.schema'
import { SOZ_374_I18N_ONAYSIZ } from './soz-374.defter'

const KOK = path.join(__dirname, '../../src/content/sk')
const oku = (p: string) => JSON.parse(fs.readFileSync(path.join(KOK, p), 'utf8')) as Record<string, string>
const EN = oku('i18n/en/train.json')
const TR = oku('i18n/tr/train.json')
const MANIFEST = JSON.parse(fs.readFileSync(path.join(KOK, 'index.json'), 'utf8')) as { i18n: { onaysiz: { tr: string[] } } }

const gosterge = { puan: 18.4, bolge: 'cheap', gun: 1000, pay: { gentle: 6.6, catch: 13.2 } }
const p14 = {
  kalip: 'zamana-yayma', kip: 'p14',
  plan: { sembol: 'BTCUSDT', tutar: 5000, adim: 30, aralik: '1d', baslangic: 'gentle' },
  varsayilan: { sembol: 'BTCUSDT', tutar: 5000, adim: 30, aralik: '1d', baslangic: 'gentle' },
  secenekler: { semboller: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'], tutarlar: [1000, 5000, 10000], adimlar: [7, 14, 30, 60], araliklar: ['1m', '1h', '1d'], baslangiclar: ['gentle', 'catch'] },
  duzUsd: 5000 / 30, ucretOrani: 0.001, aralikMs: 864e5, bitisMs: 1_800_000_000_000, gosterge,
  canli: { BTCUSDT: { fiyat: 84000, zamanMs: 1_799_999_999_000 }, ETHUSDT: null },
}

describe('S-P14-1 · gösterge DTO', () => {
  it('geçerli gösterge; null önizlemede kabul (gösterge yok = ara hâl 2)', () => {
    expect(P14GostergeSemasi.parse(gosterge)).toEqual(gosterge)
    expect(P14OnizlemeDtoSemasi.parse({ ...p14, gosterge: null }).gosterge).toBeNull()
  })
  it('sınırlar: puan/pay 0–100, bölge yalnız cheap|mid|exp, gün pozitif tamsayı, fazladan alan yok', () => {
    for (const k of [
      { ...gosterge, puan: 100.01 }, { ...gosterge, puan: -1 }, { ...gosterge, bolge: 'ucuz' }, { ...gosterge, gun: 0 }, { ...gosterge, gun: 60.5 },
      { ...gosterge, pay: { gentle: 101, catch: 0 } }, { ...gosterge, pay: { gentle: 1 } }, { ...gosterge, z: 0.3 },
    ]) expect(P14GostergeSemasi.safeParse(k).success).toBe(false)
  })
})

describe('S-P14-1 · P14 önizlemesi P06 şemasından ayrı', () => {
  it('P14 cevabı P14 şemasına uyar, P06 şemasına uymaz; `kip` olmadan P14 şeması reddeder', () => {
    expect(P14OnizlemeDtoSemasi.parse(p14)).toEqual(p14)
    expect(ZamanaYaymaOnizlemeDtoSemasi.safeParse(p14).success).toBe(false)
    const { kip: _k, ...kipsiz } = p14
    expect(P14OnizlemeDtoSemasi.safeParse(kipsiz).success).toBe(false)
    expect(P14OnizlemeDtoSemasi.safeParse({ ...p14, plan: { ...p14.plan, baslangic: 'soft' } }).success).toBe(false)
    expect(P14OnizlemeDtoSemasi.safeParse({ ...p14, plan: { ...p14.plan, parca: 7 } }).success).toBe(false)
  })
  it('sorgu: adim · baslangic; P06 `parca` alanı yok', () => {
    expect(P14OnizlemeSorgusuSemasi.parse({ adim: '30', baslangic: 'catch' })).toEqual({ adim: 30, baslangic: 'catch' })
    expect(P14OnizlemeSorgusuSemasi.safeParse({ parca: '7' }).success).toBe(false)
    expect(P14OnizlemeSorgusuSemasi.safeParse({ baslangic: 'yetis' }).success).toBe(false)
  })
})

describe('S-P14-1 · 17 `train:p14.*` sözü', () => {
  /** Pilot P14 baytı (EN) · TR Onay 132 satır numarası (DENETIM-TR-ONAY-132-P14.md). */
  const ONAYLI: Record<string, [string, string, number]> = {
    'p14.adim': ['STEPS', 'ADIM', 18],
    'p14.baslangic': ['PACED START', 'HIZLI PLAN BAŞLANGICI', 20],
    'p14.baslangic.yetis': ['CATCH-UP', 'YETİŞ', 143],
    'p14.baslangic.yumusak': ['GENTLE', 'YUMUŞAK', 142],
    'p14.bolge.orta': ['MIDDLE', 'ORTA', 55],
    'p14.bolge.pahali': ['EXPENSIVE', 'PAHALI', 16],
    'p14.bolge.ucuz': ['CHEAP', 'UCUZ', 54],
    'p14.gosterge.baslik': ['VALUATION GAUGE · DAILY CLOSES', 'DEĞERLEME GÖSTERGESİ · GÜNLÜK KAPANIŞ', 13],
    'p14.gosterge.deger': ['gauge {{p1}} · {{p2}} days', 'gösterge {{p1}} · {{p2}} gün', 56],
    'p14.gostergeYok': ['No gauge yet: daily closes have not arrived. START is locked.', 'Gösterge yok: günlük kapanışlar gelmedi. BAŞLAT kilitli.', 69],
    // Onay 224 RED → «SANAL $» (KARAR 52 g / 57; Onay 132 NOT-1 «üründe SANAL $»): TR satırı pilot baytı değil, onaylı ürün baytı
    'p14.nakit': ['CASH · VIRTUAL $', 'NAKİT · SANAL $', 17],
    'p14.plan.duz': ['FLAT', 'DÜZ', 26],
    'p14.plan.hizli': ['PACED', 'HIZLI', 27],
    'p14.serit.orta': ['MIDDLE · NO BUY', 'ORTA · ALIM YOK', 15],
    'p14.serit.pahali': ['EXPENSIVE', 'PAHALI', 16],
    'p14.serit.ucuz': ['CHEAP · BUY ZONE', 'UCUZ · ALIM BÖLGESİ', 14],
  }
  it('16 onaylı söz: EN pilot baytı, TR Onay 132 baytı', () => {
    for (const [k, [en, tr]] of Object.entries(ONAYLI)) expect([k, EN[k], TR[k]]).toEqual([k, en, tr])
  })
  it('anahtar kümesi tam 17; Onay 224 sonrası onaysız defter boş (manifest + soz-374 aynı)', () => {
    expect(Object.keys(EN).filter((k) => k.startsWith('p14.')).sort()).toEqual([...Object.keys(ONAYLI), 'p14.iskelet'].sort())
    expect(Object.keys(TR).filter((k) => k.startsWith('p14.')).sort()).toEqual([...Object.keys(ONAYLI), 'p14.iskelet'].sort())
    expect(MANIFEST.i18n.onaysiz.tr).toEqual([])
    expect(SOZ_374_I18N_ONAYSIZ).toEqual(MANIFEST.i18n.onaysiz.tr)
  })
  it('ONAY_224 mührü (DENETIM-TR-ONAY-224.md, başka göz): `p14.iskelet` ONAY (EN orkestra KARARI «is released» — LIVE rozetiyle karışmaz) · `p14.nakit` TR RED → «SANAL $»', () => {
    const sha = (x: string) => createHash('sha256').update(x, 'utf8').digest('hex').slice(0, 12)
    const ONAY_224: Record<string, [string, string]> = { 'p14.iskelet': ['25ec17b3adf3', '0089c15b2553'], 'p14.nakit': ['feca0976fe73', '21e57155b393'] }
    expect(Object.fromEntries(Object.keys(ONAY_224).map((k) => [k, [sha(TR[k] ?? ''), sha(EN[k] ?? '')]]))).toEqual(ONAY_224)
    expect([EN['p14.iskelet'], TR['p14.iskelet']]).toEqual(['Both plans open when the lesson is released.', 'Ders yayına girince iki plan açılır.'])
    expect(Object.entries(TR).filter(([k, v]) => k.startsWith('p14.') && v.includes('VIRTUAL'))).toEqual([]) // tr/ P14'te VIRTUAL $ yok
  })
})

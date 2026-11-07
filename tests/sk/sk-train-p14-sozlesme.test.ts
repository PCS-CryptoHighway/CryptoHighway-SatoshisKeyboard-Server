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
  duzUsd: 5000 / 30, ucret: { duz: 5 }, ucretOrani: 0.001, aralikMs: 864e5, bitisMs: 1_800_000_000_000, gosterge,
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
  /** S-P14-2b sözleri: K8 zil (3) + orkestra KARARI kare 2 (5; pilot P14 :356 · :528 · :542-543 baytları, yer tutucu `{{p1}}`). Onay 228 ONAY (1 bayt). */
  const P14_2B: Record<string, [string, string]> = {
    'p14.olay.adim.duz': ['Step {{p1}} / {{p2}}: flat bought at {{p3}}, paced did not.', 'Adım {{p1}} / {{p2}}: düz plan {{p3}} fiyatından aldı, hızlı plan almadı.'],
    'p14.olay.adim.iki': ['Step {{p1}} / {{p2}}: both plans bought at {{p3}}.', 'Adım {{p1}} / {{p2}}: iki plan da {{p3}} fiyatından aldı.'],
    'p14.olay.adim.void': ['Step {{p1}} / {{p2}}: no exchange record. Neither plan bought.', 'Adım {{p1}} / {{p2}}: borsa kaydı yok. İki plan da almadı.'],
    'p14.ozet.hizli': ['share of cash left, by the gauge', 'kalan nakdin payı, göstergeye göre'],
    'p14.ozet.ucret': ['FEE · {{p1}}', 'ÜCRET · {{p1}}'],
    'p14.ozet.ucretDeger': ['per fill · flat {{p1}} in all', 'dolum başına · düz toplam {{p1}}'],
    'p14.serit.pay': ['paced buys {{p1}} of cash', 'hızlı: nakitten {{p1}}'],
    'p14.serit.payYok': ['paced buys nothing', 'hızlı: alım yok'],
  }
  /** S-P14-2c (K7, denetim N5): P14 ders kartı sözü — P06 `kart.yayma` biçimi, «SLICE / PARÇA» yerine pilotun «STEP / ADIM»ı (pilot :66, Onay 132 satır 6). */
  const KART_2C: Record<string, [string, string]> = {
    'kart.adim.1m_one': ['{{p1}} MINUTE · 1 STEP A MINUTE', '{{p1}} DAKİKA · DAKİKADA 1 ADIM'],
    'kart.adim.1m_other': ['{{p1}} MINUTES · 1 STEP A MINUTE', '{{p1}} DAKİKA · DAKİKADA 1 ADIM'],
    'kart.adim.1h_one': ['{{p1}} HOUR · 1 STEP AN HOUR', '{{p1}} SAAT · SAATTE 1 ADIM'],
    'kart.adim.1h_other': ['{{p1}} HOURS · 1 STEP AN HOUR', '{{p1}} SAAT · SAATTE 1 ADIM'],
    'kart.adim.1d_one': ['{{p1}} DAY · 1 STEP A DAY', '{{p1}} GÜN · GÜNDE 1 ADIM'],
    'kart.adim.1d_other': ['{{p1}} DAYS · 1 STEP A DAY', '{{p1}} GÜN · GÜNDE 1 ADIM'],
  }
  /** Onay 229 mührü: TR · EN sha256[:12] (bayt değişirse yeni onay). */
  const ONAY_229: Record<string, [string, string]> = {
    'kart.adim.1m_one': ['7ada056bb50d', '8a423caf894d'],
    'kart.adim.1m_other': ['7ada056bb50d', '572a3b202a1f'],
    'kart.adim.1h_one': ['e7a996398dad', '8039a148803c'],
    'kart.adim.1h_other': ['e7a996398dad', '3debb933a04c'],
    'kart.adim.1d_one': ['bec15fe17ce9', 'a7274adb7e26'],
    'kart.adim.1d_other': ['bec15fe17ce9', 'f031b0d2e923'],
  }
  it('onay 229 mührü (DENETIM-TR-ONAY-229.md, başka göz): 6 kart sözünün TR + EN sha256[:12] (değişiklik yok)', () => {
    const sha = (x: string) => createHash('sha256').update(x, 'utf8').digest('hex').slice(0, 12)
    expect(Object.fromEntries(Object.keys(ONAY_229).map((k) => [k, [sha(TR[k] ?? ''), sha(EN[k] ?? '')]]))).toEqual(ONAY_229)
  })
  it('S-P14-2c kart sözü EN + TR baytı; kart anahtar ailesi P14 aralıklarının tamamı (1m · 1h · 1d)', () => {
    for (const [k, [en, tr]] of Object.entries(KART_2C)) expect([k, EN[k], TR[k]]).toEqual([k, en, tr])
    expect(Object.keys(EN).filter((k) => k.startsWith('kart.adim.')).sort()).toEqual(Object.keys(KART_2C).sort())
  })
  /** Onay 228 mührü: TR · EN sha256[:12] (bayt değişirse yeni onay). */
  const ONAY_228: Record<string, [string, string]> = {
    'p14.olay.adim.duz': ['bb3d03a196db', 'f9e9a445854d'],
    'p14.olay.adim.iki': ['61e29bbe798b', '64899dad9fb1'],
    'p14.olay.adim.void': ['bb314caf7457', '4183c25c4642'],
    'p14.ozet.hizli': ['7a4ec15d0827', 'd94642a69585'],
    'p14.ozet.ucret': ['c6f7414567b2', 'c5002ff2447a'],
    'p14.ozet.ucretDeger': ['6979887b0a7a', '440e9767f624'],
    'p14.serit.pay': ['e793dfd126e1', 'ae93cb155445'],
    'p14.serit.payYok': ['4ff3c1f2a504', '61900a0e5e6e'],
  }
  /** S-P14-2d (orkestra 11-07, 544 I-P14b): kare 3 · kare 4 · giriş durumunun eksik pilot sözleri — pilot P14 satırı · EN · TR (pilot baytı). Onay 233 bekler. */
  const P14_2D: Record<string, [string, string, string]> = {
    'p14.gosterge.bos': ['gauge: —', 'gösterge: —', ':526'],
    'p14.gosterge.kisa': ['VALUATION GAUGE', 'DEĞERLEME GÖSTERGESİ', 'kare 3 statik'],
    'p14.kur.aktif': ['A campaign is live. See the next screen.', 'Bir sefer sürüyor. Sonraki ekrana bak.', ':548'],
    'p14.kur.cevrimdisi': ['OFFLINE: no live price, START is locked.', 'ÇEVRİMDIŞI: canlı fiyat yok, BAŞLAT kilitli.', ':549'],
    'p14.kur.aliniyor': ['Buying at the live price…', 'Canlı fiyattan alınıyor…', ':558'],
    'p14.kur.alimYokCanli': ['OFFLINE: could not get a live price. Nothing was bought.', 'ÇEVRİMDIŞI: canlı fiyat alınamadı. Alım yapılmadı.', ':561'],
    'p14.kur.alimYokGosterge': ['No gauge: daily closes missing. Nothing was bought.', 'Gösterge yok: günlük kapanışlar eksik. Alım yapılmadı.', ':561'],
    'p14.kosu.seferYok': ['NO CAMPAIGN YET', 'HENÜZ SEFER YOK', ':575'],
    'p14.kosu.siradaki': ['NEXT STEP IN', 'SIRADAKİ ADIM', ':576 · :587'],
    'p14.kosu.planla': ['Plan it first, then tap START.', 'Önce planla, sonra BAŞLAT\'a dokun.', ':579'],
    'p14.kosu.adimNN': ['STEP {{p1}} / {{p2}}', 'ADIM {{p1}} / {{p2}}', ':583'],
    'p14.kosu.seferTamam': ['CAMPAIGN COMPLETE', 'SEFER TAMAM', ':585 · :666'],
    'p14.kosu.karneOk': ['SCORECARD →', 'KARNE →', ':585'],
    'p14.kosu.adimAni': ['STEP DUE', 'ADIM ANI', ':586'],
    'p14.kosu.bitisAni': ['END DUE', 'BİTİŞ ANI', ':586'],
    'p14.kosu.cevrimdisiBekliyor': ['OFFLINE · WAITING', 'ÇEVRİMDIŞI · BEKLİYOR', ':586'],
    'p14.kosu.cevrimdisiAdim': ['Offline: the step waits. Offline time does not count.', 'ÇEVRİMDIŞI: adım bekler; bu süre sayılmaz.', ':592'],
    'p14.kosu.bitti': ['Ended {{p1}}', 'Bitti {{p1}}', ':604'],
    'p14.kosu.bitisKayittan': ['end price from record', 'bitiş fiyatı kayıttan', ':604'],
    'p14.kosu.fark': ['PACED VS FLAT · NET', 'HIZLI - DÜZ · NET', 'kare 3 statik'],
    'p14.kosu.grafikBos': ['Starts with START', 'BAŞLAT ile başlar', ':635'],
    'p14.defter.baslik': ['FILL LOG', 'DOLUM DEFTERİ', 'kare 3 statik'],
    'p14.defter.adim': ['Step {{p1}}', 'Adım {{p1}}', ':613'],
    'p14.defter.gosterge': ['gauge {{p1}}', 'gösterge {{p1}}', ':611'],
    'p14.defter.gostergeYok': ['gauge —', 'gösterge —', ':611'],
    'p14.defter.void': ['VOID · no record', 'VOID · kayıt yok', ':609'],
    'p14.defter.not.nobuy': ['paced: no buy', 'hızlı: alım yok', ':612'],
    'p14.defter.not.dry': ['paced: cash gone', 'hızlı: nakit tükendi', ':612'],
    'p14.defter.not.nogauge': ['paced: no gauge', 'hızlı: gösterge yok', ':612'],
    'p14.secimRozet': ['PICK', 'SEÇİM', ':618'],
    'p14.karne.kalanNakit': ['CASH LEFT', 'KALAN NAKİT', ':658 · :674'],
    'p14.karne.dolum': ['FILLS', 'DOLUM', ':625 · :658'],
    'p14.karne.bos': ['No campaign finished yet.', 'Henüz biten sefer yok.', ':656'],
    'p14.karne.ucuzAdim': ['CHEAP STEPS', 'UCUZ ADIM', ':659 · :678'],
    'p14.karne.voidAdim': ['VOID STEPS', 'VOID ADIM', ':659 · :679'],
    'p14.karne.nakitTukendi': ['cash gone at step {{p1}}', 'nakit tükendi, adım {{p1}}', ':678'],
    'p14.karne.kayittan': ['from record {{p1}}', 'kayıttan {{p1}}', ':679'],
    'p14.karne.ikiPlan': ['TWO PLANS', 'İKİ PLAN', ':661'],
    'p14.karne.not': ['The result is what the market gave in this campaign. It does not say which plan is better in general.', 'Sonuç, bu seferde piyasanın verdiğidir. Hangi planın genel olarak daha iyi olduğunu söylemez.', 'kare 4 statik'],
    'p14.giris.suruyor': ['IN PROGRESS', 'SÜRÜYOR', ':719'],
    'p14.giris.adimSiradaki': ['Step {{p1}}/{{p2}} · next in {{p3}}', 'Adım {{p1}}/{{p2}} · sıradaki {{p3}}', ':720'],
    'p14.giris.tumAdimlar': ['All steps in · ends in {{p1}}', 'Tüm adımlar alındı · bitiş {{p1}}', ':720'],
    'p14.giris.karneHazir': ['Scorecard is ready.', 'Karne hazır.', ':721'],
    'p14.giris.baslamadi': ['NOT STARTED', 'BAŞLAMADI', ':722'],
    'p14.giris.seferYok': ['No campaign yet.', 'Henüz sefer yok.', ':722'],
  }
  /** S-P14-2d eki (548, I-P14b): dolum defteri sayacı (pilot :603, çoğul `p1`; EN tekil yeni bayt, pilot hep «STEPS») + kaynak etiketi (:610). */
  const P14_2D_EK: Record<string, [string, string, string]> = {
    'p14.defter.sayac_one': ['{{p1}} STEP · {{p2}} VOID', '{{p1}} ADIM · {{p2}} VOID', ':603 (tekil)'],
    'p14.defter.sayac_other': ['{{p1}} STEPS · {{p2}} VOID', '{{p1}} ADIM · {{p2}} VOID', ':603'],
    'p14.defter.kayit': ['record', 'kayıt', ':610'],
  }
  /** Aynı rol aynı söz (KARAR 57): pilotun bu sözleri katalogda zaten var — yeni anahtar açılmadı (pilot satırı · anahtar · EN). */
  const YENIDEN: Array<[string, string, string]> = [
    [':526', 'p14.gosterge.deger', 'gauge {{p1}} · {{p2}} days'],
    [':528', 'p14.serit.pay', 'paced buys {{p1}} of cash'],
    [':586', 'ikiplan.fiyatBekleniyor', 'WAITING FOR PRICE'],
    [':604', 'ikiplan.biter', 'Ends {{p1}}'],
    [':663', 'ikiplan.bekleyenCumle', "The sentence comes when your campaign ends, from both plans' real fills."],
    [':670', 'ikiplan.tutarBitis', 'on {{p1}} · end price {{p2}}'],
    [':721', 'durum.bitti', 'DONE'],
    ['kare 3', 'ikiplan.bastanBeri', 'SINCE START'],
  ]
  it('S-P14-2d 45 söz EN + TR baytı (pilot); yer tutucu kümesi iki dilde aynı; yeniden kullanılan rol sözleri katalogda', () => {
    const tut = (x: string) => [...x.matchAll(/\{\{p(\d+)\}\}/g)].map((m) => m[1]).sort().join(',')
    for (const [k, [en, tr]] of Object.entries(P14_2D)) {
      expect([k, EN[k], TR[k]]).toEqual([k, en, tr])
      expect([k, tut(EN[k]!)]).toEqual([k, tut(TR[k]!)])
    }
    expect(Object.keys(P14_2D)).toHaveLength(45)
    for (const [, k, en] of YENIDEN) expect([k, EN[k]]).toEqual([k, en])
    for (const [k, [en, tr]] of Object.entries(P14_2D_EK)) expect([k, EN[k], TR[k]]).toEqual([k, en, tr])
  })
  it('anahtar kümesi: S-P14-1 17 + S-P14-2b 8 + S-P14-2d 45 (+ S-P14-2c 6 kart sözü); Onay 224 + 228 + 229 sonrası defterde yalnız S-P14-2d\'nin 45 sözü, Onay 233 bekler (manifest + soz-374 aynı)', () => {
    const tum = [...Object.keys(ONAYLI), 'p14.iskelet', ...Object.keys(P14_2B), ...Object.keys(P14_2D), ...Object.keys(P14_2D_EK)].sort()
    expect(Object.keys(EN).filter((k) => k.startsWith('p14.')).sort()).toEqual(tum)
    expect(Object.keys(TR).filter((k) => k.startsWith('p14.')).sort()).toEqual(tum)
    expect(MANIFEST.i18n.onaysiz.tr.filter((k: string) => k.startsWith('train:p14.'))).toEqual([...Object.keys(P14_2D), ...Object.keys(P14_2D_EK)].map((k) => `train:${k}`).sort()) // S-P14-2d: Onay 233 bekler
    expect(SOZ_374_I18N_ONAYSIZ).toEqual(MANIFEST.i18n.onaysiz.tr)
  })
  it('onay 228 mührü (DENETIM-TR-ONAY-228.md, başka göz): 8 sözün TR + EN sha256[:12]; `p14.olay.adim.duz` TR DEĞİŞTİR → «düz plan … hızlı plan» (bağlamsız zilde «hızlı almadı» «çabuk almadı» okunurdu)', () => {
    const sha = (x: string) => createHash('sha256').update(x, 'utf8').digest('hex').slice(0, 12)
    expect(Object.fromEntries(Object.keys(ONAY_228).map((k) => [k, [sha(TR[k] ?? ''), sha(EN[k] ?? '')]]))).toEqual(ONAY_228)
    expect(TR['p14.olay.adim.duz']).toBe('Adım {{p1}} / {{p2}}: düz plan {{p3}} fiyatından aldı, hızlı plan almadı.')
  })
  it('S-P14-2b sözleri EN + TR baytı (kare 2: pilot baytı; değer yer tutucusu sunucunun biçimlediği sayı)', () => {
    for (const [k, [en, tr]] of Object.entries(P14_2B)) expect([k, EN[k], TR[k]]).toEqual([k, en, tr])
  })
  it('ONAY_224 mührü (DENETIM-TR-ONAY-224.md, başka göz): `p14.iskelet` ONAY (EN orkestra KARARI «is released» — LIVE rozetiyle karışmaz) · `p14.nakit` TR RED → «SANAL $»', () => {
    const sha = (x: string) => createHash('sha256').update(x, 'utf8').digest('hex').slice(0, 12)
    const ONAY_224: Record<string, [string, string]> = { 'p14.iskelet': ['25ec17b3adf3', '0089c15b2553'], 'p14.nakit': ['feca0976fe73', '21e57155b393'] }
    expect(Object.fromEntries(Object.keys(ONAY_224).map((k) => [k, [sha(TR[k] ?? ''), sha(EN[k] ?? '')]]))).toEqual(ONAY_224)
    expect([EN['p14.iskelet'], TR['p14.iskelet']]).toEqual(['Both plans open when the lesson is released.', 'Ders yayına girince iki plan açılır.'])
    expect(Object.entries(TR).filter(([k, v]) => k.startsWith('p14.') && v.includes('VIRTUAL'))).toEqual([]) // tr/ P14'te VIRTUAL $ yok
  })
})

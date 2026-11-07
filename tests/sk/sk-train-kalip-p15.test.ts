/**
 * TRAIN · S-P15-2 — kalıp `sikisma` (P15) saf kuralı + kayıt eki (sahte okuyucularla). P15-PLAN-2026-11-06 §3 kabul S-P15-2.
 *
 *  K — akış sınıfı (pilot `flowClass` sırası) · rozet · açılış · seçim (GİT/TERS/GEÇ) · iç karar bekçisi (bir kez) ·
 *      puan (P03 kuralı, pencere zamanla) · dolum yönü + iki bacak ücret · VOID nodata · seçimsiz YOK.
 *  R — karne + cümle + görünür durum (sözleşme şemalarıyla) · push metni (P03 baytı aynı, d1 K8).
 *  E — kayıt eki: kapılar (istemci tur açma 400, oyuncu gövdesi katı), `kararCanliFiyatGerekir` iç kararda false,
 *      K2 (`kararOncesiMumlar` yok, önizleme/bekleme `sonIslem` çağırmaz), kart kancası yok, `kararSonrasi` okuma
 *      hatasında `part` yazar ve isteği düşürmez (K4), bekleme `p15Izleme` (açık çağrının canlı rozeti).
 *
 * Mumlar: `vektorler/atr.json` (gerçek Binance 15m kaydı) — aralık ve puan gerçek kapanışlarla.
 */
import fs from 'fs'
import path from 'path'

import type { Mum } from '../../src/features/market/klines.service'
import { dolumUcretiP1x, type CanliFiyat, type DersSabitleri, type TrainTurDurumu, type TurGorunumu } from '../../src/features/sk-train/kalip.arayuz'
import { cagriAraligi, isaretliP1x, pilotDolumu } from '../../src/features/sk-train/kalip/cagri'
import {
  akisRozeti,
  akisSinifi,
  pozisyonYonu,
  sikismaGorunurDurum,
  sikismaKalibi,
  sikismaKarnesi,
  type SikismaAcilisi,
  type SikismaDurumu,
} from '../../src/features/sk-train/kalip/sikisma'
import { sikismaEkiKur, trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { p15NobetBelleginiSil, type P15Okuyuculari } from '../../src/features/sk-train/p15.okuma'
import { p15Cumleleri } from '../../src/features/sk-train/sonuc.cumlesi'
import { turOlayiPushMetni } from '../../src/features/sk-train/sunucu.isleri'
import {
  AkisRozetiSemasi,
  P15IzlemeSemasi,
  SikismaGorunurDurumSemasi,
  SikismaKarnesiSemasi,
  SikismaSonucSemasi,
  type SikismaKarnesi,
} from '../../src/features/sk-train/train.schema'
import type { AkisOkumasi } from '../../src/features/sk-train/zorunlu-akis.okuyucu'

const KOK = path.join(__dirname, '../..')
const IV = 15 * 60_000
type AtrVektoru = { mumlar: Array<[number, string, string, string, string, number]> }
const VEKTOR = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/atr.json'), 'utf-8')) as AtrVektoru
const MUMLAR: Mum[] = VEKTOR.mumlar.map(([openTime, o, h, l, c, closeTime]) => ({ openTime, open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: 1, closeTime }))

const iz = (deger: unknown, kaynakIzi = 'EKEHBYKZ') => ({ deger, kaynakIzi })
const S = {
  FEE: iz(0.001, 'UCT88WB1'), IV: iz('15m'), N: iz(20), M: iz(5), CALL_S: iz(60), ROUND: iz(5), SIZE: iz(1000), SYMS: iz('BTCUSDT,ETHUSDT,SOLUSDT'),
} as unknown as DersSabitleri

// Aralık: ilk 20 kapanmış mum; kırılım mumu 21. (index 20).
const ARALIK = cagriAraligi(S, MUMLAR.slice(0, 20))!
const KIRILIM = MUMLAR[20]!
const acilis = (yon: 1 | -1): SikismaAcilisi => ({
  sembol: 'BTCUSDT', yon, kirilimMumMs: KIRILIM.openTime, aralikSonMumMs: MUMLAR[19]!.openTime, ust: ARALIK.ust, alt: ARALIK.alt, seviye: yon > 0 ? ARALIK.ust : ARALIK.alt,
})
const canli = (fiyat: number, zamanMs = KIRILIM.openTime + 5_000): CanliFiyat => ({ sembol: 'BTCUSDT', fiyat, zamanMs, kaynak: 'perp-son-islem:1' })
const YUKARI = () => canli(ARALIK.ust + 50)
const ASAGI = () => canli(ARALIK.alt - 50)

function gorunum(karar: SikismaAcilisi, a: ReturnType<typeof sikismaKalibi.ac>, ek: Partial<TurGorunumu<SikismaAcilisi, SikismaDurumu>> = {}): TurGorunumu<SikismaAcilisi, SikismaDurumu> {
  return {
    kalip: 'sikisma', durum: a.durum, sembol: a.sembol, aralik: a.aralik, karar, durumVerisi: a.durumVerisi, acilisMumMs: KIRILIM.openTime,
    sonIslenenMumMs: null, dolumlar: a.dolumlar, oyuncuKarari: false, ...ek,
  }
}
function acik(yon: 1 | -1 = 1) {
  const k = acilis(yon)
  return gorunum(k, sikismaKalibi.ac(S, sikismaKalibi.dogrula(S, k), yon > 0 ? YUKARI() : ASAGI()))
}
function sec(t: TurGorunumu<SikismaAcilisi, SikismaDurumu>, secim: string, c: CanliFiyat | null = t.karar.yon > 0 ? YUKARI() : ASAGI(), simdi = KIRILIM.openTime + 10_000) {
  const a = sikismaKalibi.kararVer!(S, t, { secim }, c, simdi)
  return { ...t, durum: a.durum, durumVerisi: a.durumVerisi, dolumlar: [...t.dolumlar, ...a.dolumlar] }
}
const hata = (f: () => unknown) => {
  try {
    f()
  } catch (e) {
    return e as { kod?: string; http?: number }
  }
  throw new Error('hata bekleniyordu')
}
const okuma = (s: number, k: number, kismi = false): AkisOkumasi => ({ sikisan$: s, karsi$: k, nSikisan: s > 0 ? 2 : 0, nKarsi: k > 0 ? 1 : 0, kismi, kapsamBas: KIRILIM.openTime - IV, altSinir: true })
const ROZET_ON = akisRozeti(okuma(5000, 1000))

describe('K · kural', () => {
  it('akış sınıfı pilot sırası (P15-T099:493): okuma yok → part · kısmi → part · sıkışan > 0 ∧ > karşı → on · değilse off; rozet şemayla geçer', () => {
    expect([akisSinifi(null), akisSinifi(okuma(9, 1, true)), akisSinifi(okuma(9, 1)), akisSinifi(okuma(4, 4)), akisSinifi(okuma(0, 0)), akisSinifi(okuma(1, 9))])
      .toEqual(['part', 'part', 'on', 'off', 'off', 'off'])
    for (const r of [akisRozeti(null), akisRozeti(okuma(9, 1, true)), ROZET_ON, akisRozeti(okuma(0, 0))]) expect(AkisRozetiSemasi.safeParse(r).success).toBe(true)
    expect(akisRozeti(null)).toEqual({ sinif: 'part', sikisan$: null, karsi$: null, nSikisan: null, nKarsi: null, kismi: true })
  })

  it('açılış: kırılım yoksa 400; son karar = min(açılış + 60 sn, kırılım mumu kapanışı); akış null doğar; P03 açılışının `ortHacim`i yok', () => {
    const t = acik(1)
    expect(t.durum).toBe('BEKLIYOR')
    expect(t.durumVerisi).toMatchObject({ sembol: 'BTCUSDT', yon: 1, kirilimMumMs: KIRILIM.openTime, sonKararMs: KIRILIM.openTime + 5_000 + 60_000, secim: null, akis: null, takerPayi: null })
    expect(hata(() => sikismaKalibi.ac(S, acilis(1), canli(ARALIK.ust - 1)))).toMatchObject({ kod: 'INVALID_DECISION' })
    expect(hata(() => sikismaKalibi.dogrula(S, { ...acilis(1), ortHacim: 1 }))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    const gec = sikismaKalibi.ac(S, acilis(1), canli(ARALIK.ust + 50, KIRILIM.openTime + IV - 10_000))
    expect(gec.durumVerisi.sonKararMs).toBe(KIRILIM.openTime + IV) // mum kapanışını geçmez
  })

  it('seçim: GİT kırılım yönünde (yukarı → BUY), TERS ters yönde (yukarı → SELL), GEÇ dolumsuz ve canlı fiyatsız; YOK/GIR/BEKLE 400; ikinci seçim ve süre sonu WINDOW_CLOSED', () => {
    const git = sec(acik(1), 'GIT')
    expect([git.durum, git.dolumlar.map((d) => [d.yon, d.fiyat, d.kaynak])]).toEqual(['ACIK', [['BUY', ARALIK.ust + 50, 'perp-son-islem:1']]])
    expect(sec(acik(1), 'TERS').dolumlar.map((d) => d.yon)).toEqual(['SELL'])
    expect(sec(acik(-1), 'TERS').dolumlar.map((d) => d.yon)).toEqual(['BUY'])
    expect(sec(acik(1), 'GEC', null).dolumlar).toEqual([])
    expect(hata(() => sec(acik(1), 'GIT', null))).toMatchObject({ kod: 'MARKET_OFFLINE' })
    for (const s of ['YOK', 'GIR', 'BEKLE']) expect(hata(() => sec(acik(1), s))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    expect(hata(() => sec(git, 'GEC'))).toMatchObject({ kod: 'WINDOW_CLOSED' })
    expect(hata(() => sec(acik(1), 'GIT', YUKARI(), KIRILIM.openTime + 5_000 + 60_000))).toMatchObject({ kod: 'WINDOW_CLOSED' })
    expect([pozisyonYonu(1, 'GIT'), pozisyonYonu(1, 'TERS'), pozisyonYonu(-1, 'TERS')]).toEqual([1, -1, 1])
  })

  it('iç karar: rozet seçimde bir kez yazılır, ikincisi DEĞİŞTİRMEZ; seçimden ve süre sonundan önce 400; seçimsizde süre sonunda yazılır', () => {
    const ic = { akis: ROZET_ON, takerPayi: 0.6 }
    expect(hata(() => sikismaKalibi.kararVer!(S, acik(1), ic, null, KIRILIM.openTime + 10_000))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    const git = sec(acik(1), 'GIT')
    const a1 = sikismaKalibi.kararVer!(S, git, ic, null, KIRILIM.openTime + 11_000)
    expect([a1.durum, a1.dolumlar, a1.durumVerisi.akis, a1.durumVerisi.takerPayi]).toEqual(['ACIK', [], ROZET_ON, 0.6])
    const a2 = sikismaKalibi.kararVer!(S, { ...git, durumVerisi: a1.durumVerisi }, { akis: akisRozeti(null), takerPayi: null }, null, KIRILIM.openTime + 12_000)
    expect([a2.durumVerisi.akis, a2.durumVerisi.takerPayi]).toEqual([ROZET_ON, 0.6])
    const sonra = sikismaKalibi.kararVer!(S, acik(1), ic, null, KIRILIM.openTime + 5_000 + 60_000)
    expect([sonra.durum, sonra.durumVerisi.secim, sonra.durumVerisi.akis]).toEqual(['BEKLIYOR', null, ROZET_ON])
  })

  it('puan: kırılım mumundan sonraki 5. kapanış seviyenin ötesinde → TUTTU, değilse GERİ DÖNDÜ; dolum yönü + iki bacak ücret; net = brüt − ücretler; sonuç şemayla geçer', () => {
    const sonrakiler = MUMLAR.slice(20, 26)
    const besinci = MUMLAR[25]!
    for (const yon of [1, -1] as const) {
      for (const secim of ['GIT', 'TERS'] as const) {
        const t = sec(acik(yon), secim)
        const a = sikismaKalibi.ilerlet(S, t, sonrakiler)
        const s = a.sonuc as Record<string, number | boolean | string>
        const tuttu = yon > 0 ? besinci.close > ARALIK.ust : besinci.close < ARALIK.alt
        expect([a.durum, s.sonucTuru, s.tuttu, s.cikis, s.cikisMumMs]).toEqual(['KAPANDI', tuttu ? 'tuttu' : 'geriDondu', tuttu, besinci.close, besinci.openTime])
        const poz = secim === 'TERS' ? -yon : yon
        const giris = t.dolumlar[0]!
        expect([giris.yon, a.dolumlar[0]!.yon]).toEqual([poz > 0 ? 'BUY' : 'SELL', poz > 0 ? 'SELL' : 'BUY'])
        const brut = Math.round(((besinci.close - giris.fiyat) / giris.fiyat) * poz * 1000 * 100)
        expect([s.brutP1x, s.ucretGirisP1x, s.ucretCikisP1x]).toEqual([brut === 0 ? 0 : brut, giris.ucretP1x, a.dolumlar[0]!.ucretP1x])
        expect(s.netP1x).toBe((s.brutP1x as number) - giris.ucretP1x - a.dolumlar[0]!.ucretP1x)
        expect(a.netP1x).toBe(s.netP1x)
        expect(SikismaSonucSemasi.safeParse(s).success).toBe(true)
      }
    }
  })

  it('GEÇ: dolum yok, puan yazılır (sayılır); seçimsiz: ilk kapanmış mumda YOK, KACIRILDI_GECERLI, sayılmaz, ücret 0', () => {
    const gec = sikismaKalibi.ilerlet(S, sec(acik(1), 'GEC', null), MUMLAR.slice(20, 26))
    expect([gec.durum, gec.dolumlar, (gec.sonuc as { islem: boolean }).islem, (gec.sonuc as { sayilir: boolean }).sayilir]).toEqual(['KAPANDI', [], false, true])
    const t = acik(1)
    const ilk = sikismaKalibi.ilerlet(S, t, [KIRILIM])
    expect([ilk.durum, ilk.durumVerisi.secim, ilk.durumVerisi.secimMs, ilk.durumVerisi.sonraki]).toEqual(['BEKLIYOR', 'YOK', t.durumVerisi.sonKararMs, 0])
    const son = sikismaKalibi.ilerlet(S, { ...t, durumVerisi: ilk.durumVerisi }, MUMLAR.slice(21, 26))
    const s = son.sonuc as Record<string, unknown>
    expect([son.durum, s.secim, s.sayilir, s.islem, s.brutP1x, s.netP1x, s.ucretGirisP1x]).toEqual(['KACIRILDI_GECERLI', 'YOK', false, false, null, null, 0])
    expect(SikismaSonucSemasi.safeParse(s).success).toBe(true)
  })

  it('puan penceresi zamanla: delik (beklenen mum yerine sonraki) → VOID nodata; kırılım mumu tekrar verilse sayılmaz; 15m olmayan mum RangeError', () => {
    const t = sec(acik(1), 'GIT')
    const v = sikismaKalibi.ilerlet(S, t, [KIRILIM, MUMLAR[21]!, MUMLAR[23]!])
    expect([v.durum, v.sonuc]).toEqual(['VOID', { void: 'nodata', beklenenMumMs: MUMLAR[22]!.openTime, gelenMumMs: MUMLAR[23]!.openTime }])
    const a = sikismaKalibi.ilerlet(S, t, [KIRILIM, KIRILIM, MUMLAR[21]!])
    expect([a.durum, a.durumVerisi.sonraki]).toEqual(['ACIK', 1])
    expect(() => sikismaKalibi.ilerlet(S, t, [{ ...MUMLAR[21]!, closeTime: MUMLAR[21]!.openTime + 60_000 - 1 }])).toThrow(RangeError)
  })
})

describe('R · karne, cümle, görünür durum, push', () => {
  const kapandi = (yon: 1 | -1, secim: 'GIT' | 'TERS' | 'GEC', rozet: ReturnType<typeof akisRozeti> | null) => {
    const t = sec(acik(yon), secim, secim === 'GEC' ? null : undefined)
    const dv = rozet ? sikismaKalibi.kararVer!(S, t, { akis: rozet, takerPayi: null }, null, KIRILIM.openTime + 11_000).durumVerisi : t.durumVerisi
    const a = sikismaKalibi.ilerlet(S, { ...t, durumVerisi: dv }, MUMLAR.slice(20, 26))
    return { durum: a.durum, ucretP1x: (a.sonuc as { ucretGirisP1x: number }).ucretGirisP1x + (a.sonuc as { ucretCikisP1x: number }).ucretCikisP1x, sonuc: a.sonuc as Record<string, unknown> }
  }

  it('karne: akış × N/TUT/DÖN (rozet yoksa part), seçim × N/NET (işlem yoksa null), toplamlar, VOID ayrı; şema + puan null; cümle anahtarları', () => {
    const turlar = [kapandi(1, 'GIT', ROZET_ON), kapandi(-1, 'TERS', akisRozeti(okuma(0, 0))), kapandi(1, 'GEC', null), { durum: 'VOID' as const, ucretP1x: 100, sonuc: { void: 'offline' } }]
    const k = sikismaKarnesi(turlar)
    expect([k.akis.on.n, k.akis.off.n, k.akis.part.n, k.kirilim, k.void]).toEqual([1, 1, 1, 3, { n: 1, ucretP1x: 100 }])
    expect([k.secim.GIT.n, k.secim.TERS.n, k.secim.GEC.n, k.secim.GEC.netP1x, k.secim.YOK]).toEqual([1, 1, 1, null, { n: 0, netP1x: null }])
    expect(k.netP1x).toBe((k.secim.GIT.netP1x ?? 0) + (k.secim.TERS.netP1x ?? 0))
    expect(k.tuttu + k.geriDondu).toBe(3)
    const cumle = p15Cumleleri({ kirilim: k.kirilim, akis: k.akis, secim: { GIT: k.secim.GIT, TERS: k.secim.TERS, GEC: k.secim.GEC }, ucretP1x: k.ucretP1x })
    expect(cumle.map((c) => c.anahtar)).toEqual(['akisli', 'akisliTuttu', 'akissiz', 'kismi', 'git', 'ters', 'gec', 'ucret'])
    expect(cumle[0]!.degerler).toEqual({ n: { tur: 'sayi', deger: 3, ondalik: 0 }, on: { tur: 'sayi', deger: 1, ondalik: 0 } })
    expect(cumle[6]!.degerler).toEqual({ p: { tur: 'sayi', deger: 1, ondalik: 0 } })
    expect(SikismaKarnesiSemasi.safeParse({ ...k, cumle, puan: null }).success).toBe(true)
    expect(p15Cumleleri({ ...{ kirilim: 1, ucretP1x: 0 }, akis: { on: { n: 1, tuttu: 1 }, off: { n: 0, tuttu: 0 }, part: { n: 0, tuttu: 0 } }, secim: { GIT: { n: 0, netP1x: null }, TERS: { n: 0, netP1x: null }, GEC: { n: 1, netP1x: null } } }).map((c) => c.anahtar))
      .toEqual(['akisli', 'akisliTuttu', 'git', 'ters', 'gec', 'ucret']) // N2: off 0 → «0 of 0» satırı yok
    // N2 (orkestra KARAR; bayrak kapalı → hepsi part): sıfırlı akış satırı yok, yalnız «kısmen ölçüldü»
    expect(p15Cumleleri({ kirilim: 5, ucretP1x: 799, akis: { on: { n: 0, tuttu: 0 }, off: { n: 0, tuttu: 0 }, part: { n: 5, tuttu: 3 } }, secim: { GIT: { n: 2, netP1x: -11 }, TERS: { n: 2, netP1x: 115 }, GEC: { n: 1, netP1x: null } } }).map((c) => c.anahtar))
      .toEqual(['kismi', 'git', 'ters', 'gec', 'ucret'])
  })

  it('X27 · `sayilan` = puanı biten SEÇİMLİ çağrılar (GİT + TERS + GEÇ); seçimsiz (YOK), süren ve VOID sayılmaz; karne kancası sunucu sayısını verir (istemci saymaz, KARAR 61)', () => {
    const t = acik(1)
    const ilk = sikismaKalibi.ilerlet(S, t, [KIRILIM])
    const yok = sikismaKalibi.ilerlet(S, { ...t, durumVerisi: ilk.durumVerisi }, MUMLAR.slice(21, 26))
    expect([yok.durum, (yok.sonuc as { sayilir: boolean }).sayilir]).toEqual(['KACIRILDI_GECERLI', false])
    const yokTuru = { durum: yok.durum, ucretP1x: 0, sonuc: yok.sonuc as Record<string, unknown> }
    const surenTuru = { durum: 'ACIK' as const, ucretP1x: 0, sonuc: null }
    const voidTuru = { durum: 'VOID' as const, ucretP1x: 100, sonuc: { void: 'offline' } }
    const secimli = [kapandi(1, 'GIT', ROZET_ON), kapandi(-1, 'TERS', akisRozeti(okuma(0, 0))), kapandi(1, 'GEC', null)]
    const k = sikismaKarnesi([...secimli, yokTuru, surenTuru, voidTuru])
    expect([k.kirilim, k.sayilan, k.secim.YOK.n]).toEqual([4, 3, 1])
    expect(k.sayilan).toBe(k.secim.GIT.n + k.secim.TERS.n + k.secim.GEC.n)
    expect(sikismaKarnesi([yokTuru, surenTuru, voidTuru]).sayilan).toBe(0)
    expect(sikismaKarnesi([]).sayilan).toBe(0)
    const ozet = (x: { durum: TrainTurDurumu; ucretP1x: number; sonuc: Record<string, unknown> | null }) => ({ ...x, oyuncuKarari: true, netP1x: null })
    const turlar = [...secimli, yokTuru, surenTuru, voidTuru].map(ozet)
    const ek = sikismaEkiKur({} as P15Okuyuculari)
    const acikKarne = ek.karne!(S, { dersId: 'p15', durum: 'ACIK', baslangicP1x: 1_000_000, turlar, dersTurlari: turlar }) as SikismaKarnesi
    expect([acikKarne.sayilan, acikKarne.kirilim, acikKarne.cumle]).toEqual([3, 4, null])
    const bitti = ek.karne!(S, { dersId: 'p15', durum: 'BITTI', baslangicP1x: 1_000_000, turlar, dersTurlari: turlar }) as SikismaKarnesi
    expect(bitti.sayilan).toBe(3)
    expect(bitti.cumle![0]!.degerler.n).toEqual({ tur: 'sayi', deger: bitti.sayilan, ondalik: 0 }) // cümle de aynı sayıdan
    expect(SikismaKarnesiSemasi.safeParse(bitti).success).toBe(true)
  })

  it('cümle anahtarları ve yer tutucuları ders içeriğiyle birebir (`p15.json › sonucCumleleri`, EN + TR; C-P15)', () => {
    const ders = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/train/dersler/p15.json'), 'utf-8')) as { kalip: string; metin: Record<'en' | 'tr', { sonucCumleleri: Record<string, string> }> }
    expect(ders.kalip).toBe('sikisma')
    const tam = p15Cumleleri({ kirilim: 5, akis: { on: { n: 1, tuttu: 1 }, off: { n: 2, tuttu: 1 }, part: { n: 2, tuttu: 0 } }, secim: { GIT: { n: 2, netP1x: -11 }, TERS: { n: 2, netP1x: 115 }, GEC: { n: 1, netP1x: null } }, ucretP1x: 799 })
    for (const dil of ['en', 'tr'] as const) {
      const sablon = ders.metin[dil].sonucCumleleri
      expect(Object.keys(sablon).sort()).toEqual(tam.map((c) => c.anahtar).sort())
      for (const c of tam) expect([c.anahtar, (sablon[c.anahtar]!.match(/\{\{(\w+)\}\}/g) ?? []).map((x) => x.slice(2, -2)).sort()]).toEqual([c.anahtar, Object.keys(c.degerler).sort()])
    }
  })

  it('vektör (gerçek Binance perp kaydı, pilotun `sentence`i): iki turun net ve ücret toplamı Server P1X hesabıyla pilot cümlesindeki sayı', () => {
    type Kayit = { dir: 1 | -1; choice: 'ride' | 'fade' | 'pass'; entry: number | null; exit: number }
    const v = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p15.json'), 'utf-8')) as { turlar: Array<{ liste: Kayit[]; cumle: { en: string[] } }> }
    expect(v.turlar.length).toBeGreaterThanOrEqual(2)
    const c = { fee: 0.001, size: 1000 }
    const ucret = (fiyat: number, adet: number) => dolumUcretiP1x(fiyat, adet, c.fee)
    for (const tur of v.turlar) {
      const net = { ride: 0, fade: 0 }
      let fee = 0
      for (const e of tur.liste) {
        if (e.entry === null) continue
        const poz = e.choice === 'fade' ? -e.dir : e.dir
        const adet = c.size / e.entry
        const brut = isaretliP1x(pilotDolumu({ ...c } as never, e.entry, e.exit, poz as 1 | -1)!.gross!)
        const f = ucret(e.entry, adet) + ucret(e.exit, adet)
        net[e.choice as 'ride' | 'fade'] += brut - f
        fee += f
      }
      const m = tur.cumle.en[1]!.match(/net (-?)\$([\d,]+\.\d{2})\), faded \d+ \(net (-?)\$([\d,]+\.\d{2})\).*Fees: \$([\d,]+\.\d{2})/)!
      const cent = (isaret: string, x: string) => (isaret ? -1 : 1) * Math.round(Number(x.replace(/,/g, '')) * 100)
      // Pilot $ toplar, sonda cent'e yuvarlar; Server her bacağı (brüt · giriş ücreti · çıkış ücreti) cent'e yuvarlar (P03 kuralı,
      // `cagri.ts` P1X notu) → fark işlem başına en çok 1 cent (ölçüldü: tur-1 TERS 114 ↔ 115 · tur-2 ücret 800 ↔ 801).
      const islem = (s: string) => tur.liste.filter((e) => e.choice === s && e.entry !== null).length
      expect(Math.abs(net.ride - cent(m[1]!, m[2]!))).toBeLessThanOrEqual(islem('ride'))
      expect(Math.abs(net.fade - cent(m[3]!, m[4]!))).toBeLessThanOrEqual(islem('fade'))
      expect(Math.abs(fee - cent('', m[5]!))).toBeLessThanOrEqual(islem('ride') + islem('fade'))
    }
  })

  it('görünür durum senkron ve donmuş: seçim, puanlanan, rozet, taker, tur yeri; şemayla geçer', () => {
    const t = sec(acik(1), 'TERS')
    const dv = { ...sikismaKalibi.kararVer!(S, t, { akis: ROZET_ON, takerPayi: 0.42 }, null, KIRILIM.openTime + 11_000).durumVerisi, turYeri: { turNo: 1, yer: 2 } }
    const g = sikismaGorunurDurum(S, dv)
    expect(g).toEqual({ secim: 'TERS', sonKararMs: dv.sonKararMs, puanlanan: 0, puanMumu: 5, akis: ROZET_ON, takerPayi: 0.42, turYeri: { turNo: 1, yer: 2 } })
    expect(SikismaGorunurDurumSemasi.safeParse(g).success).toBe(true)
    expect(sikismaGorunurDurum(S, acik(1).durumVerisi)).toMatchObject({ secim: null, akis: null, takerPayi: null, turYeri: null })
  })

  it('push (d1 K8): P15 başlığı kendi metni; P03 ve P05 baytı aynı', () => {
    const an = new Date('2026-10-08T10:15:42Z')
    expect(turOlayiPushMetni('sikisma', 'P15', 'LONG', 'BTCUSDT', an)).toEqual({
      en: { baslik: 'Train · squeeze break', govde: 'P15 · LONG BTCUSDT · until 10:15:42 UTC' },
      tr: { baslik: 'Train · sıkışma kırılımı', govde: "P15 · LONG BTCUSDT · 10:15:42 UTC'ye kadar" },
    })
    expect(turOlayiPushMetni('cagri', 'P03', 'LONG', 'BTCUSDT', an)).toEqual({
      en: { baslik: 'Train · range break', govde: 'P03 · LONG BTCUSDT · until 10:15:42 UTC' },
      tr: { baslik: 'Train · kırılım', govde: "P03 · LONG BTCUSDT · 10:15:42 UTC'ye kadar" },
    })
    expect(turOlayiPushMetni('isaret', 'P05', 'SHORT', 'BTCUSDT', an).en).toEqual({ baslik: 'Train · move flagged', govde: 'P05 · SHORT BTCUSDT · until 10:15 UTC' })
  })
})

describe('E · kayıt eki (sahte okuyucular)', () => {
  const defter: string[] = []
  const okuyucu = (o: { akis?: (yon: number) => Promise<AkisOkumasi | null>; taker?: number | null } = {}): P15Okuyuculari => ({
    akisOku: async (s, yon, from, to) => (defter.push(`akis:${s}:${yon}:${from}:${to}`), o.akis ? o.akis(yon) : okuma(5000, 1000)),
    takerPayi: async (s, _a, ac) => (defter.push(`taker:${s}:${ac}`), o.taker === null ? null : { acilisMs: ac, alici: 6, hacim: 10, pay: o.taker ?? 0.6 }),
    sonEmirler: async (_ss, n) => (defter.push(`son:${n}`), [{ sembol: 'BTCUSDT', taraf: 'short', usd: 12_000, zamanMs: KIRILIM.openTime + 1_000 }]),
    kapsamOku: async (from, to) => (defter.push(`kapsam:${from}:${to}`), { kismi: false, kapsamBas: from }),
  })
  beforeEach(() => {
    defter.length = 0
    p15NobetBelleginiSil()
  })

  it('kayıtta: piyasa usdm-perp-islem, sunucu açar, sefer 0 · ROUND · IV; istemci tur açma 400; oyuncu gövdesi katı; iç kararda canlı gerekmez; K2: karar öncesi mum yok; kart kancası yok', async () => {
    const k = trainKalipKaydi().find((x) => x.id === 'sikisma')!
    expect([k.piyasa, k.sunucuAcar!(S), k.seferTanimi!(S, 'P15'), k.kararOncesiMumlar]).toEqual(['usdm-perp-islem', true, { baslangicP1x: 0, hedefTur: 5, aralik: '15m' }, undefined])
    expect([k.kartOkuma, k.kartBolge, k.kartTahmin, k.kartMumSecimi, k.kartYayma, k.kartTurSuresi, k.kartBitis].filter((x) => x !== undefined)).toEqual([])
    await expect(k.istemciTurAc!({ karar: {} } as never)).rejects.toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    expect(k.istemciKarari!({ secim: 'GIT' })).toEqual({ secim: 'GIT' })
    for (const g of [{ secim: 'GIT', akis: ROZET_ON }, { akis: ROZET_ON, takerPayi: 0.5 }, { secim: 'YOK' }]) expect(hata(() => k.istemciKarari!(g))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    const gerekir = k.kararCanliFiyatGerekir as (x: unknown) => boolean
    expect([gerekir({ secim: 'GEC' }), gerekir({ secim: 'GIT' }), gerekir({ akis: ROZET_ON, takerPayi: null })]).toEqual([true, true, false])
  })

  it('kararSonrasi: pencere [kırılım mumu, seçim anı] (+1 yön, kırılım mumu taker) → sunucuKarari bir kez; akış okunamazsa part yazar; sunucuKarari atsa da istek düşmez; rozet varsa okumaz', async () => {
    const t = sec(acik(1), 'GIT')
    const yazilan: unknown[] = []
    const b = (ek: object = {}) => ({ turId: 't1', sabitler: S, durum: 'ACIK', durumVerisi: t.durumVerisi, saat: () => KIRILIM.openTime + 12_000, sunucuKarari: async (x: unknown) => void yazilan.push(x), ...ek }) as never
    await sikismaEkiKur(okuyucu()).kararSonrasi!(b())
    expect(defter).toEqual([`akis:BTCUSDT:1:${KIRILIM.openTime}:${KIRILIM.openTime + 10_000}`, `taker:BTCUSDT:${KIRILIM.openTime}`])
    expect(yazilan).toEqual([{ akis: ROZET_ON, takerPayi: 0.6 }])
    await sikismaEkiKur(okuyucu({ akis: async () => { throw new Error('redis kopuk') }, taker: null })).kararSonrasi!(b())
    expect(yazilan[1]).toEqual({ akis: akisRozeti(null), takerPayi: null })
    await expect(sikismaEkiKur(okuyucu()).kararSonrasi!(b({ sunucuKarari: async () => { throw new Error('db') } }))).resolves.toBeUndefined()
    defter.length = 0
    await sikismaEkiKur(okuyucu()).kararSonrasi!(b({ durumVerisi: { ...t.durumVerisi, akis: ROZET_ON } }))
    expect(defter).toEqual([])
  })

  it('bekleme: p15Izleme (P03 ızgara satırı + kapsam + son emirler + bu mum + açık çağrının canlı rozeti, pencere [kırılım mumu, şimdi]); spot `sonIslem` çağrılmaz; taze fiyat yoksa null', async () => {
    const t = acik(-1)
    const simdi = KIRILIM.openTime + 20_000
    let sonIslem = 0
    const b = (canliVar: boolean) => ({
      dersId: 'P15', sabitler: S, simdiMs: simdi, tazeMs: 60_000,
      kapanmisMumlar: async () => MUMLAR.slice(0, 20),
      canli: async (s: string) => (canliVar ? { sembol: s, fiyat: ARALIK.alt - 50, zamanMs: simdi - 1_000 } : null),
      sonIslem: async () => (sonIslem += 1, null),
      turlar: [{ ...t, kalip: 'sikisma' as const }],
    }) as never
    const r = await sikismaEkiKur(okuyucu()).bekleme!(b(true))
    const iz = r.p15Izleme!
    expect(P15IzlemeSemasi.safeParse(iz).success).toBe(true)
    expect(iz.satirlar.map((x) => [x.sembol, x.hal])).toEqual([['BTCUSDT', 'kirilim'], ['ETHUSDT', 'disarida'], ['SOLUSDT', 'disarida']])
    expect(iz.cagriRozeti).toEqual({ sembol: 'BTCUSDT', kirilimMumMs: KIRILIM.openTime, yon: -1, akis: ROZET_ON, takerPayi: 0.6 })
    expect(iz.buMum[0]).toMatchObject({ sembol: 'BTCUSDT', short$: 5000, long$: 1000, kismi: false, takerPayi: 0.6 })
    expect([iz.akisKapsam, iz.sonEmirler.length, sonIslem]).toEqual([{ tam: true, kapsamBas: KIRILIM.openTime - IV }, 1, 0])
    // aşağı kırılım: canlı rozet sıkışan = long (yön −1), pencere sonu ŞİMDİ (karar penceresi sonu değil); bu mum özeti yön +1
    expect(defter).toContain(`akis:BTCUSDT:-1:${KIRILIM.openTime}:${simdi}`)
    expect(defter).toContain(`akis:BTCUSDT:1:${KIRILIM.openTime}:${simdi}`)
    expect((await sikismaEkiKur(okuyucu()).bekleme!(b(false))).p15Izleme).toBeNull()
  })

  it('önizleme: yalnız akış kapsamı (okunamazsa null); spot `sonIslem` çağrılmaz', async () => {
    let sonIslem = 0
    const b = { dersId: 'P15', sabitler: S, sorgu: {}, simdiMs: KIRILIM.openTime + 1_000, kapanmisMumlar: async () => null, canli: async () => null, sonIslem: async () => (sonIslem += 1, null) } as never
    expect(await sikismaEkiKur(okuyucu({ akis: async () => okuma(0, 0, true) })).onizleme!(b)).toEqual({ kalip: 'sikisma', akisKapsam: { tam: false, kapsamBas: KIRILIM.openTime - IV } })
    p15NobetBelleginiSil()
    expect(await sikismaEkiKur(okuyucu({ akis: async () => { throw new Error('x') } })).onizleme!(b)).toEqual({ kalip: 'sikisma', akisKapsam: null })
    expect(sonIslem).toBe(0)
  })
})

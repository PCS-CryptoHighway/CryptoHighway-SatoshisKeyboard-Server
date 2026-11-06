/**
 * SK TRAIN · P12 «Loss mirror» — kalıp `tp-sl-tur` P12 dalı, saf (S-P12-2, 2026-11-06)
 * `P12-PLAN-2026-11-06.md` §3 Kural + kabul S-P12-2: (a) saf · (b) plan/kapanış vektörle birebir · (e) elle dolum (istekten sonraki
 * ilk işlem; aynı işlem seviyeye değerse seviye kuralı) · (f) `T ≤ girisMs` · (g) HAND → `sonuc.izleme` + `izlemeAc` aynı adımda ·
 * (h) karne · (j) cümle dalları · (m) izleme aralığı '1s' · ŞİMDİ KAPAT kalıp kapısı (8) · görünür `kapatIstegiMs` · önizleme.
 * Vektör: C-P12 `tests/sk/train/vektorler/p12.json` — gerçek BTCUSDT kaydı + pilotun kendi fonksiyonları (`plan` · `settle` · `stats` ·
 * `sentence`). Kanıtı kayıtlı turlar kanıtın TAMAMIYLA, öteki turlar kayıttaki DOKUNAN gerçek işlemle oynar (P11 emsali).
 */
import fs from 'fs'
import path from 'path'

import type { Mum } from '../../src/features/market/klines.service'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import { izlemeAdimi } from '../../src/features/sk-train/izleme'
import { BellekTurMotoru, TrainHatasi, type BellekTur, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import {
  P01_SABITLERI,
  P12_SABITLERI,
  TP_SL_IZLEME_ARALIGI,
  aggTradeOrnegi,
  isaretliP1x,
  kapanmisAtr,
  ornekMi,
  p01Plani,
  p12KararKur,
  p12Karne,
  p12Onizleme,
  p12Plani,
  tpSlGorunurDurum,
  tpSlIslemKaydiGerekir,
  tpSlKalibi,
  tpSlKararUcu,
  tpSlTurAcUcu,
  type P12Karari,
  type TpSlDurumu,
  type TpSlTurOzeti,
} from '../../src/features/sk-train/kalip/tp-sl-tur'
import { trainIcerigiOku } from '../../src/features/sk-train/icerik.yukleyici'
import { kalipSuresi } from '../../src/features/sk-train/ilerleme.service'
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { p12Cumleleri } from '../../src/features/sk-train/sonuc.cumlesi'
import { P12OnizlemeDtoSemasi, TpSlGorunurDurumSemasi } from '../../src/features/sk-train/train.schema'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any
const KOK = path.resolve(__dirname, '../..')
const V: Herhangi = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p12.json'), 'utf8'))
const P01V: Herhangi = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p01.json'), 'utf8'))
const DERS: Herhangi = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/train/dersler/p12.json'), 'utf8'))
const S = DERS.sabitler as DersSabitleri
const yakin = (a: number, b: number, bagil = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(bagil * Math.max(1, Math.abs(b)))
type Satir = [number, number, number, number, number, number, number]
const mum = (r: Satir): Mum => ({ openTime: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5], closeTime: r[6] })
/** Vektör kanıtı: `['a', T, p, a]` aggTrade (gerçek sıra) · `['m', t, o, h, l, c, v, T]` kapanmış 1m mum (seviyeye dokunmaz). */
const kanitCoz = (x: Herhangi[]): Mum => (x[0] === 'a' ? aggTradeOrnegi({ a: x[3], p: x[2], q: 0, T: x[1] }) : mum(x.slice(1) as Satir))
const sirala = (k: Mum[]) => k.sort((a, b) => a.openTime - b.openTime || (ornekMi(a) && ornekMi(b) ? a.sira - b.sira : 0))
const islem = (T: number, p: number, a: number) => aggTradeOrnegi({ a, p, q: 0, T })
const M15: Mum[] = (P01V.atrMumlari.mumlar as Satir[]).map(mum)

function hata(f: () => unknown): TrainHatasi {
  try {
    f()
  } catch (h) {
    if (h instanceof TrainHatasi) return h
    throw h
  }
  throw new Error('TrainHatasi bekleniyordu')
}

/** Kalıbın saf çağrıları için tur görünümü (bellek motorunun `gorunum`u özel). */
const gor = (t: BellekTur): Herhangi => ({ kalip: t.kalip, durum: t.durum, sembol: t.sembol, aralik: t.aralik, karar: t.karar, durumVerisi: t.durumVerisi, acilisMumMs: t.acilisMumMs, sonIslenenMumMs: t.sonIslenenMumMs, dolumlar: [...t.dolumlar], oyuncuKarari: t.oyuncuKarari, kapandiMs: t.kapandiMs })
const kararOf = (t: Herhangi): P12Karari => ({ ders: 'P12', tpAtr: 2, slAtr: 1, atr: t.atr.deger, atrMumMs: t.atr.sonMumMs, atrMumSayisi: t.atr.mumSayisi, atrAraligi: '15m' })

/** Motor + açık P12 turu (canlı giriş vektörden). */
function turKur(t: Herhangi, saat: { simdi: number }) {
  const motor = new BellekTurMotoru({ saat: () => saat.simdi, tazeMs: TAZE_MS, kaliplar: [tpSlKalibi] })
  const sefer = motor.seferAc({ userId: 'u1', dersId: 'P12', icerikSurumu: 1, baslangicP1x: 0, hedefTur: 10, sabitler: S })
  const tur = motor.turAc({ seferId: sefer.id, kalip: 'tp-sl-tur', karar: kararOf(t), canli: { sembol: 'BTCUSDT', fiyat: t.giris.fiyat, zamanMs: t.giris.zamanMs }, idemKey: `i-${t.ad}`, oyuncuKarari: true })
  return { motor, sefer, tur }
}

/** Vektör turunu oyna: canlı giriş → (elle kipinde) istek `req` anında ŞİMDİ KAPAT → kanıt → KAPANDI. */
function oyna(t: Herhangi): { tur: BellekTur; motor: BellekTurMotoru; saat: { simdi: number } } {
  const saat = { simdi: t.giris.zamanMs + 400 }
  const { motor, tur } = turKur(t, saat)
  const d = t.cikis.dokunan
  const kanit = sirala(t.kanit ? (t.kanit as Herhangi[][]).map(kanitCoz) : [islem(d.T, d.p, d.a)])
  if (t.req !== null) {
    // İstek ANINA kadarki kanıt önce işlenir (hat isteği o anda görmüştür); istek öncesi işlem istek kuralını tetiklemez.
    const once = kanit.filter((m) => m.closeTime < t.req)
    if (once.length) {
      saat.simdi = once[once.length - 1]!.closeTime + 1
      motor.mumlariIsle(tur.id, once)
    }
    saat.simdi = t.req
    if (motor.turlar.get(tur.id)!.durum === 'ACIK') motor.kararVer(tur.id, { islem: 'kapat' }, { sembol: 'BTCUSDT', fiyat: t.giris.fiyat, zamanMs: t.req - 300 })
  }
  saat.simdi = kanit[kanit.length - 1]!.closeTime + 5_000
  if (motor.turlar.get(tur.id)!.durum === 'ACIK') motor.mumlariIsle(tur.id, kanit)
  return { tur: motor.turlar.get(tur.id)!, motor, saat }
}
const OYNANAN = new Map<string, { tur: BellekTur; motor: BellekTurMotoru; saat: { simdi: number } }>(V.turlar.map((t: Herhangi) => [t.ad, oyna(t)]))
const ozet = (b: BellekTur): TpSlTurOzeti => ({ durum: b.durum, oyuncuKarari: true, netP1x: b.netP1x, sonuc: b.sonuc })

describe('P12 · sabitler ve eski build güvenliği (§3 ders 9)', () => {
  it('p12.json sabitleri pilotla aynı (K → TP_KAT · B → SL_ATR); P12_SABITLERI = p12.json; TP_SL_* · FLAG_MS · IVLER · STOP_* · SERIES · SYMS yok', () => {
    const p = V.pilotSabitleri
    expect([S.FEE!.deger, S.RISK!.deger, S.N!.deger, S.TP_KAT!.deger, S.SL_ATR!.deger, S.IV!.deger, S.ELLE_KAPANIS!.deger]).toEqual([p.FEE, p.RISK, p.N, p.K, p.B, p.IV, 1])
    expect(P12_SABITLERI).toEqual(S)
    for (const ad of ['TP_SL_MIN', 'TP_SL_MAX', 'TP_SL_ADIM', 'TP_SL_VARSAYILAN', 'FLAG_MS', 'IVLER', 'STOP_MIN', 'STOP_MAX', 'STOP_ADIM', 'STOP_VARSAYILAN', 'SERIES', 'SYMS']) expect([ad, ad in S]).toEqual([ad, false])
  })
  it('sefer tanımı P12 (oyuncu açar, N kapanan tur, aralık IV); kart süresi «10 × 15M»; tek açık tur kapısı P01 sözüyle; karar anı kilit içinde + izleme yalnız P12', () => {
    const ek = trainKalipKaydi().find((k) => k.id === 'tp-sl-tur')!
    expect(ek.seferTanimi!(S, 'P12')).toEqual({ baslangicP1x: 0, hedefTur: 10, aralik: '15m', sembol: 'BTCUSDT' })
    expect(ek.sunucuAcar!(S)).toBe(false)
    expect(ek.kartMumSecimi!(S)).toBeNull() // P12 kartı `mumSecimi` taşımaz (§3 ders 6)
    expect(kalipSuresi(trainIcerigiOku().dersler.get('P12')!)).toEqual({ aralik: '15m', tur: 10 })
    expect(['P01', 'P05', 'P11', 'P12'].map((d) => ek.tekAcikTur!(d))).toEqual(['A round is already open', null, 'A round is already open', 'A round is already open'])
    // d1 E3: bayrak yalnız P12'de; P01 · P05 · P11 (ve öteki dersler) karar anı yeri değişmez.
    expect(['P01', 'P05', 'P11', 'P12', 'P08'].map((d) => [ek.kararAniKilitte!(d), ek.izlemeDersi!(d)])).toEqual([[false, false], [false, false], [false, false], [true, true], [false, false]])
    // §3 Uçlar: P12 kararında oyuncu alanı yok → {} ; P01 kararı AYNEN.
    expect(ek.kararGorunur!(kararOf(V.turlar[0]))).toEqual({})
    const p01 = { ders: 'P01', tpAtr: 1, slAtr: 1, atr: 10, atrMumMs: 0, atrMumSayisi: 500, atrAraligi: '15m' }
    expect(ek.kararGorunur!(p01)).toBe(p01)
  })
})

describe('P12 · plan ve kapanış — pilot `plan` / `settle` / `check` birebir (b) (e) (f)', () => {
  it('her turun planı: p12Plani = p01Plani(TP_KAT·SL_ATR, SL_ATR) = pilot `plan`; SL\'de net tam −RISK', () => {
    expect(V.turlar).toHaveLength(51)
    for (const t of V.turlar) {
      const pl = p12Plani(S, t.giris.fiyat, t.atr.deger)
      expect(pl).toEqual(p01Plani(S, t.giris.fiyat, t.atr.deger, 2, 1))
      for (const k of ['tp', 'sl', 'qty', 'gTp', 'fTp', 'nTp', 'gSl', 'fSl', 'nSl'] as const) yakin(pl[k], t.plan[k])
      yakin(pl.nSl, -100)
    }
  })

  it('ATR = girişten önce kapanmış 15m mumlardan Wilder (vektörün giriş örneği); iç karar {} gövdeden, alan gelirse 400; ATR yoksa 409', () => {
    const g = V.girisOrnegi
    const olcum = kapanmisAtr(M15, M15[M15.length - 1]!.closeTime + 1, 14)!
    const k = p12KararKur(S, {}, M15, M15[M15.length - 1]!.closeTime + 1)
    expect(k).toEqual({ ders: 'P12', tpAtr: 2, slAtr: 1, atr: olcum.atr, atrMumMs: olcum.sonMumMs, atrMumSayisi: olcum.mumSayisi, atrAraligi: '15m' })
    expect(g.atr.deger).toBeGreaterThan(0)
    for (const govde of [{ tpAtr: 2 }, { slAtr: 1 }, { islem: 'kapat' }, null, []]) expect(hata(() => p12KararKur(S, govde, M15, Date.now())).kod).toBe('INVALID_DECISION')
    expect(hata(() => p12KararKur(S, {}, M15.slice(0, 5), Date.now())).kod).toBe('MARKET_OFFLINE')
  })

  it('her vektör turu motorda pilotla aynı kapanır: res · çıkış fiyatı · t1 · tutma · net (TP seviyeden, SL ve HAND tetikleyen işlemden)', () => {
    let hand = 0
    for (const t of V.turlar) {
      const { tur: b } = OYNANAN.get(t.ad)!
      expect([t.ad, b.durum, b.sonuc!.res]).toEqual([t.ad, 'KAPANDI', t.sonuc.res])
      const cikis = t.sonuc.res === 'TP' ? t.plan.tp : t.cikis.fiyat
      yakin(b.sonuc!.cikis as number, cikis)
      expect([b.sonuc!.t0, b.sonuc!.t1, b.sonuc!.sureS]).toEqual([t.sonuc.t0, t.sonuc.t1, (t.sonuc.t1 - t.sonuc.t0) / 1000])
      expect(Math.abs(b.netP1x! - isaretliP1x(t.sonuc.pnl))).toBeLessThanOrEqual(1)
      if (t.sonuc.res === 'SL') expect(b.netP1x!).toBeLessThanOrEqual(-10_000) // kaymalı SL kötü yazılır (seviyede tam −RISK)
      if (t.sonuc.res === 'HAND') {
        hand += 1
        expect(t.cikis.dokunan.T).toBeGreaterThanOrEqual(t.req) // istekten SONRAKİ ilk işlem (vektör `a`/`T` birebir)
        expect([b.sonuc!.cikisKaynagi, b.sonuc!.kapatIstegiMs, b.sonuc!.izleme]).toEqual([`gecmis-aggTrades:${t.cikis.dokunan.a}`, t.req, { tp: b.sonuc!.tp, sl: b.sonuc!.sl }])
      } else expect(['kapatIstegiMs' in b.sonuc!, 'izleme' in b.sonuc!]).toEqual([false, false])
    }
    expect(hand).toBe(20)
  })

  it('kanıtı tam kayıtlı elle turlarında istek öncesi işlemler isteği tetiklemez; HAND ilk T ≥ istek işleminden', () => {
    const tam = V.turlar.filter((t: Herhangi) => t.kanit && t.req !== null)
    expect(tam.length).toBeGreaterThanOrEqual(2)
    for (const t of tam) {
      const islemler = (t.kanit as Herhangi[][]).filter((x) => x[0] === 'a')
      expect(islemler.some((x) => x[1] < t.req && x[1] > t.giris.zamanMs)).toBe(true) // istek öncesi gerçek işlem var
      const ilk = islemler.filter((x) => x[1] >= t.req).sort((a, b) => a[1] - b[1] || a[3] - b[3])[0]!
      if (t.sonuc.res === 'HAND') expect([ilk[1], ilk[3]]).toEqual([t.cikis.dokunan.T, t.cikis.dokunan.a])
    }
  })

  // Sentetik dizi (saf; 540 §5 (3) + d1 K7): gerçek kayıtta bulunmayan sınırlar.
  const sentetik = () => {
    const t = V.turlar.find((x: Herhangi) => x.kip === 'elle')
    const saat = { simdi: t.giris.zamanMs + 400 }
    const k = turKur(t, saat)
    const d = k.tur.durumVerisi as Extract<TpSlDurumu, { faz: 'pozisyon' }>
    return { ...k, saat, d, t0: t.giris.zamanMs }
  }
  const iste = (k: ReturnType<typeof sentetik>, an: number) => {
    k.saat.simdi = an
    return k.motor.kararVer(k.tur.id, { islem: 'kapat' }, { sembol: 'BTCUSDT', fiyat: k.d.giris, zamanMs: an - 100 })
  }

  it('istekten sonraki ilk işlem TP\'ye değiyorsa TP @ seviye; SL\'ye değiyorsa SL @ işlem; değmiyorsa HAND @ işlem (pilot `check` sırası)', () => {
    for (const [fiyat, res, cikis] of [['tp+', 'TP', 'tp'], ['sl-', 'SL', 'p'], ['ara', 'HAND', 'p']] as const) {
      const k = sentetik()
      const req = k.t0 + 60_000
      iste(k, req)
      const p = fiyat === 'tp+' ? k.d.tp + 5 : fiyat === 'sl-' ? k.d.sl - 5 : k.d.giris + 1
      k.saat.simdi = req + 10_000
      k.motor.mumlariIsle(k.tur.id, [islem(req + 1, p, 7)])
      const b = k.motor.turlar.get(k.tur.id)!
      expect([fiyat, b.sonuc!.res, b.sonuc!.cikis]).toEqual([fiyat, res, cikis === 'tp' ? k.d.tp : p])
      expect([fiyat, k.motor.izlemeler.has(k.tur.id)]).toEqual([fiyat, res === 'HAND']) // (g) izleme yalnız HAND
    }
  })

  it('T == istek işlemi HAND\'dir (T ≥ istek); istekten önceki işlem tetiklemez', () => {
    const k = sentetik()
    const req = k.t0 + 60_000
    iste(k, req)
    k.saat.simdi = req + 10_000
    k.motor.mumlariIsle(k.tur.id, [islem(req - 1, k.d.giris + 2, 1), islem(req, k.d.giris + 3, 2)])
    const b = k.motor.turlar.get(k.tur.id)!
    expect([b.sonuc!.res, b.sonuc!.cikis, b.sonuc!.t1]).toEqual(['HAND', k.d.giris + 3, req])
  })

  it('(f) T ≤ girisMs işlem P12 turuna uygulanmaz (kalıbın yayındaki kuralı; T == girisMs sınırı) — istek girişten önceki ana yazılmış olsa da', () => {
    const k = sentetik()
    // Kalıp kararı saf çağrıyla: istek = giriş anı (ilk işlem T == girisMs ATLANIR, T = girisMs + 1 HAND).
    const ac = tpSlKalibi.kararVer!(S, gor(k.tur), { islem: 'kapat' }, null, k.t0)
    expect((ac.durumVerisi as Herhangi).kapatIstegiMs).toBe(k.t0)
    const y = tpSlKalibi.ilerlet(S, { ...gor(k.tur), durumVerisi: ac.durumVerisi }, [islem(k.t0, k.d.tp + 9, 1), islem(k.t0, k.d.sl - 9, 2), islem(k.t0 + 1, k.d.giris + 1, 3)])
    expect([y.durum, y.sonuc!.res, y.sonuc!.t1]).toEqual(['KAPANDI', 'HAND', k.t0 + 1])
  })

  it('istek anını kapsayan / izleyen 1m mum işlem kaydı ister (TS-1 sorusu evet) ve tek başına VOID eder (tahmin yok, KARAR 42 b); istek yokken değmeyen mum geçer', () => {
    const k = sentetik()
    const req = k.t0 + 120_000
    const m1 = (t: number): Mum => ({ openTime: t, open: k.d.giris, high: k.d.giris + 1, low: k.d.giris - 1, close: k.d.giris, volume: 1, closeTime: t + 59_999 })
    const dIstek = { ...k.d, kapatIstegiMs: req }
    expect([tpSlIslemKaydiGerekir(k.d, m1(req - 30_000)), tpSlIslemKaydiGerekir(dIstek, m1(req - 30_000)), tpSlIslemKaydiGerekir(dIstek, m1(req - 120_000))]).toEqual([false, true, false])
    const once = tpSlKalibi.ilerlet(S, gor(k.tur), [m1(req - 30_000)])
    expect(once.durum).toBe('ACIK')
    iste(k, req)
    k.saat.simdi = req + 120_000
    k.motor.mumlariIsle(k.tur.id, [m1(req - 30_000)])
    const b = k.motor.turlar.get(k.tur.id)!
    expect([b.durum, b.sonuc!.neden]).toEqual(['VOID', 'istek-anini-kapsayan-mum'])
    expect(k.motor.izlemeler.has(k.tur.id)).toBe(false)
  })

  it('istekten sonra işlem kaydı gelmezse tur VOID (S6 kopuş kuralı motorda; bitenTur artmaz); izleme açılmaz', () => {
    const k = sentetik()
    iste(k, k.t0 + 60_000)
    const b = k.motor.voidEt(k.tur.id, 'veri yok', { kaynak: 'aggTrades' })
    expect(b.durum).toBe('VOID')
    expect(k.motor.seferler.get(k.tur.seferId)!.bitenTur).toBe(0)
    expect(k.motor.izlemeler.size).toBe(0)
  })

  it('(m) P12 turunun aralığı TP_SL_IZLEME_ARALIGI (\'1s\'); kanıt yalnız işlem kaydı (`ornekKaynagi: islem`)', () => {
    const k = sentetik()
    expect([k.tur.aralik, TP_SL_IZLEME_ARALIGI]).toEqual(['1s', '1s'])
    expect(trainKalipKaydi().find((x) => x.id === 'tp-sl-tur')!.ornekKaynagi).toBe('islem')
  })
})

describe('P12 · ŞİMDİ KAPAT kalıp kapısı (8) · görünür durum · kararVer dolum yazmaz', () => {
  const t = V.turlar.find((x: Herhangi) => x.kip === 'elle')
  it('iç karar .strict() {islem:"kapat"} dışı → 400; ilk istek kapatIstegiMs = karar anı, tur ACIK, dolum YOK; ikinci istek tur değişmez (ilk anı kalır)', () => {
    const saat = { simdi: t.giris.zamanMs + 400 }
    const { motor, tur } = turKur(t, saat)
    const c = (an: number) => ({ sembol: 'BTCUSDT', fiyat: t.giris.fiyat, zamanMs: an - 100 })
    for (const k of [{}, { islem: 'kapat', an: 1 }, { islem: 'tut' }, { secim: 'gir' }, null]) expect(hata(() => motor.kararVer(tur.id, k, c(saat.simdi))).kod).toBe('INVALID_DECISION')
    saat.simdi = t.giris.zamanMs + 30_000
    const b1 = motor.kararVer(tur.id, { islem: 'kapat' }, c(saat.simdi))
    expect([b1.durum, (b1.durumVerisi as Herhangi).kapatIstegiMs, b1.dolumlar.length, b1.sonuc]).toEqual(['ACIK', t.giris.zamanMs + 30_000, 1, null])
    saat.simdi += 2_000
    const b2 = motor.kararVer(tur.id, { islem: 'kapat' }, c(saat.simdi))
    expect([b2.durum, (b2.durumVerisi as Herhangi).kapatIstegiMs, b2.dolumlar.length]).toEqual(['ACIK', t.giris.zamanMs + 30_000, 1])
    // görünür durum: kapatIstegiMs dolu (ara hâl 6); strict şemadan geçer
    const g = tpSlGorunurDurum(S, b2.durumVerisi as TpSlDurumu, b2.karar as Herhangi, null, true)
    expect(TpSlGorunurDurumSemasi.parse(g)).toEqual(g)
    expect([g.ders, g.kapatIstegiMs, g.tp, g.sl]).toEqual(['P12', t.giris.zamanMs + 30_000, (b2.durumVerisi as Herhangi).tp, (b2.durumVerisi as Herhangi).sl])
  })

  it('canlı bayatsa ŞİMDİ KAPAT 409 MARKET_OFFLINE (kalıptan önce; ikinci dokunuş da) — kapatIstegiMs yazılmaz', () => {
    const saat = { simdi: t.giris.zamanMs + 400 }
    const { motor, tur } = turKur(t, saat)
    saat.simdi = t.giris.zamanMs + 60_000
    const bayat = { sembol: 'BTCUSDT', fiyat: t.giris.fiyat, zamanMs: saat.simdi - TAZE_MS - 1 }
    expect(hata(() => motor.kararVer(tur.id, { islem: 'kapat' }, bayat)).kod).toBe('MARKET_OFFLINE')
    expect(hata(() => motor.kararVer(tur.id, { tut: 1 }, bayat)).kod).toBe('MARKET_OFFLINE')
    expect((motor.turlar.get(tur.id)!.durumVerisi as Herhangi).kapatIstegiMs).toBeNull()
  })

  it('kapanmış P12 turuna dokunuş 409 ROUND_CLOSED (dolumdan sonra gelen ŞİMDİ KAPAT); P01 turuna istek P01 mesajıyla 400', () => {
    const { tur, motor } = OYNANAN.get(V.turlar.find((x: Herhangi) => x.sonuc.res === 'HAND').ad)!
    expect(hata(() => motor.kararVer(tur.id, { islem: 'kapat' }, null)).kod).toBe('ROUND_CLOSED')
    // P01 dalı aynen: «no in-round decision» (P11 · P05 dalları değişmez)
    const p1 = P01V.vakalar[0]
    let simdi = p1.giris.zamanMs + 400
    const m1 = new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [tpSlKalibi] })
    const sf = m1.seferAc({ userId: 'u1', dersId: 'P01', icerikSurumu: 1, baslangicP1x: 0, hedefTur: 10, sabitler: P01_SABITLERI })
    const tp1 = m1.turAc({ seferId: sf.id, kalip: 'tp-sl-tur', karar: { ders: 'P01', tpAtr: 1, slAtr: 1, atr: 100, atrMumMs: 0, atrMumSayisi: 500, atrAraligi: '15m' }, canli: { sembol: 'BTCUSDT', fiyat: 80_000, zamanMs: simdi - 100 }, idemKey: 'p01', oyuncuKarari: true })
    const h = hata(() => m1.kararVer(tp1.id, { islem: 'kapat' }, { sembol: 'BTCUSDT', fiyat: 80_000, zamanMs: simdi - 100 }))
    expect([h.kod, h.message]).toEqual(['INVALID_DECISION', 'P01 rounds take no in-round decision (the ticket is locked)'])
    simdi += 1
  })

  it('kararVer dolum yazmaz: P12 dalında `cikis` yok (nöbet) — dolum yalnız pozisyonuYurut\'ta', () => {
    const kaynak = fs.readFileSync(path.join(KOK, 'src/features/sk-train/kalip/tp-sl-tur.ts'), 'utf8')
    const govde = kaynak.slice(kaynak.indexOf('function p12KapatKarari('), kaynak.indexOf('export const tpSlKalibi'))
    expect(govde.length).toBeGreaterThan(100)
    expect(/cikis|dolum\(|KAPANDI|izlemeAc/.test(govde)).toBe(false)
    expect(govde).toContain('dolumlar: []')
  })

  it('dogrula: P12 iç kararında stop/TP ders sabiti (SL_ATR · TP_KAT × SL_ATR) ve ATR mumu IV; başkası 400', () => {
    const k = kararOf(t)
    expect(tpSlKalibi.dogrula(S, k)).toEqual(k)
    for (const bozuk of [{ ...k, tpAtr: 3 }, { ...k, slAtr: 2, tpAtr: 4 }, { ...k, atrAraligi: '1m' }, { ...k, ekstra: 1 }]) expect(hata(() => tpSlKalibi.dogrula(S, bozuk)).kod).toBe('INVALID_DECISION')
  })

  it('P01 · P05 · P11 görünür durumunda kapatIstegiMs null; P12 açılışta null', () => {
    const saat = { simdi: t.giris.zamanMs + 400 }
    const { tur } = turKur(t, saat)
    expect(tpSlGorunurDurum(S, tur.durumVerisi as TpSlDurumu, tur.karar as Herhangi, null, true).kapatIstegiMs).toBeNull()
    const p01d = { ...(tur.durumVerisi as Herhangi), ders: 'P01', kapatIstegiMs: 123 }
    expect(tpSlGorunurDurum(P01_SABITLERI, p01d, { ders: 'P01', tpAtr: 1, slAtr: 1, atr: 100, atrMumMs: 0, atrMumSayisi: 500, atrAraligi: '15m' }, null, true).kapatIstegiMs).toBeNull()
  })

  it('bellek uçları (DB ikizi): {kalip, karar:{}} P12 turu açar; {karar:{islem:"kapat"}} iki katman (motor sarmalı + iç karar)', async () => {
    let simdi = M15[M15.length - 1]!.closeTime + 2_000
    const motor = new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [tpSlKalibi] })
    const sefer = motor.seferAc({ userId: 'u1', dersId: 'P12', icerikSurumu: 1, baslangicP1x: 0, hedefTur: 10, sabitler: S })
    const b = { motor, saat: () => simdi, mumlar15m: () => M15, canli: () => ({ sembol: 'BTCUSDT', fiyat: M15[M15.length - 1]!.close, zamanMs: simdi - 100 }) }
    await expect(tpSlTurAcUcu(b, sefer.id, { kalip: 'tp-sl-tur', karar: { slAtr: 1 } }, 'k0')).rejects.toMatchObject({ kod: 'INVALID_DECISION' })
    const tur = await tpSlTurAcUcu(b, sefer.id, { kalip: 'tp-sl-tur', karar: {} }, 'k1')
    expect((tur.karar as Herhangi).ders).toBe('P12')
    await expect(tpSlTurAcUcu(b, sefer.id, { kalip: 'tp-sl-tur', karar: {} }, 'k2')).rejects.toMatchObject({ message: 'A round is already open' })
    await expect(tpSlKararUcu(b, tur.id, { islem: 'kapat' })).rejects.toMatchObject({ kod: 'INVALID_DECISION' }) // dış katman: {karar:{…}}
    await expect(tpSlKararUcu(b, tur.id, { karar: { islem: 'kapat', x: 1 } })).rejects.toMatchObject({ kod: 'INVALID_DECISION' }) // iç .strict()
    simdi += 1_000
    const k = await tpSlKararUcu(b, tur.id, { karar: { islem: 'kapat' } })
    expect((k.durumVerisi as Herhangi).kapatIstegiMs).toBe(simdi)
  })
})

describe('P12 · önizleme (§3 Uçlar)', () => {
  it('canlı + ATR → plan (P01 alanları, p12Plani ile); canlı yoksa ya da ATR ölçülemezse alan null (409 değil); şemadan geçer', () => {
    const simdi = M15[M15.length - 1]!.closeTime + 2_000
    const c = { sembol: 'BTCUSDT', fiyat: 80_000, zamanMs: simdi - 100 }
    const o = p12Onizleme(S, M15, c, simdi)
    expect(P12OnizlemeDtoSemasi.parse(o)).toEqual(o)
    const olcum = kapanmisAtr(M15, simdi, 14)!
    const pl = p12Plani(S, 80_000, olcum.atr)
    expect(o).toEqual({
      ders: 'P12', sembol: 'BTCUSDT', canli: { fiyat: 80_000, zaman: new Date(simdi - 100).toISOString() },
      atr: { deger: olcum.atr, aralik: '15m', mumSayisi: olcum.mumSayisi, sonMumMs: olcum.sonMumMs },
      plan: { giris: 80_000, tp: pl.tp, sl: pl.sl, adet: pl.qty, hedefNetP1x: isaretliP1x(pl.nTp), stopNetP1x: isaretliP1x(pl.nSl), ucretTpP1x: isaretliP1x(pl.fTp), ucretSlP1x: isaretliP1x(pl.fSl) },
    })
    expect([p12Onizleme(S, M15, null, simdi).plan, p12Onizleme(S, M15, null, simdi).canli]).toEqual([null, null])
    expect([p12Onizleme(S, null, c, simdi).atr, p12Onizleme(S, null, c, simdi).plan]).toEqual([null, null])
    expect(p12Onizleme(S, M15, { ...c, sembol: 'ETHUSDT' }, simdi).canli).toBeNull()
  })
})

describe('P12 · izleme (S1-a) — vektörün izleme vakaları', () => {
  it('HAND turlarının izlemesi: t1 sonrası ilk değen seviye pilotla birebir (TP · SL); bellek motoru izlemesi aynı', () => {
    let n = 0
    for (const t of V.turlar.filter((x: Herhangi) => x.sonuc.res === 'HAND')) {
      const { tur, motor } = OYNANAN.get(t.ad)!
      const z = t.izleme
      const islemler = sirala(z.kanit && z.kanit.length ? (z.kanit as Herhangi[][]).map(kanitCoz) : [islem(z.dokunan.T, z.dokunan.p, z.dokunan.a)])
      expect([t.ad, izlemeAdimi({ tp: tur.sonuc!.tp as number, sl: tur.sonuc!.sl as number, t1Ms: tur.sonuc!.t1 as number }, islemler)]).toEqual([t.ad, { sonra: z.sonra, sonraMs: z.sonraMs }])
      OYNANAN.get(t.ad)!.saat.simdi = islemler[islemler.length - 1]!.closeTime + 5_000
      const sonra = motor.izlemeIsle(tur.id, islemler, null)
      expect([t.ad, sonra.sonra, sonra.sonraMs]).toEqual([t.ad, z.sonra, z.sonraMs])
      n += 1
    }
    expect(n).toBe(20)
  })

  it('kayıt yerine yalnız 1m mum (sinir izlemeVoid): mum kanıt değildir → izleme sürer; kayıt alınamazsa VOID (motor kopuş kuralı)', () => {
    const z = V.sinirlar.izlemeVoid
    const t = V.turlar.find((x: Herhangi) => x.ad === z.kaynakTur)
    const { tur } = OYNANAN.get(t.ad)!
    const kanit = (z.kanit as Herhangi[][]).map(kanitCoz)
    const yalnizIslem = sirala(kanit.filter(ornekMi))
    const a = izlemeAdimi({ tp: tur.sonuc!.tp as number, sl: tur.sonuc!.sl as number, t1Ms: tur.sonuc!.t1 as number }, sirala(kanit))
    expect(a).toEqual(izlemeAdimi({ tp: tur.sonuc!.tp as number, sl: tur.sonuc!.sl as number, t1Ms: tur.sonuc!.t1 as number }, yalnizIslem))
    expect(a).toBe('devam')
    expect(z.beklenen).toBe('VOID')
  })
})

describe('P12 · karne (h) + cümle (j) — pilot `stats` / `sentence`', () => {
  const izlemeOf = (b: BellekTur, motor: BellekTurMotoru) => {
    const z = motor.izlemeler.get(b.id)
    return z ? [{ t1Ms: z.t1Ms, sonra: z.sonra, sonraMs: z.sonraMs }] : []
  }
  const defter = (d: Herhangi, cozulsun: boolean) => {
    const turlar: TpSlTurOzeti[] = []
    const izlemeler: Herhangi[] = []
    for (const r of d.turlar) {
      const t = V.turlar.find((x: Herhangi) => x.ad === r.kaynak)
      const { tur, motor, saat } = oyna(t)
      if (cozulsun && t.sonuc.res === 'HAND') {
        const z = t.izleme
        const iz = sirala(z.kanit && z.kanit.length ? (z.kanit as Herhangi[][]).map(kanitCoz) : [islem(z.dokunan.T, z.dokunan.p, z.dokunan.a)])
        saat.simdi = iz[iz.length - 1]!.closeTime + 5_000
        motor.izlemeIsle(tur.id, iz, null)
      }
      turlar.push(ozet(tur))
      izlemeler.push(...izlemeOf(tur, motor))
    }
    return { turlar, izlemeler }
  }

  it('beş gerçek defter: n · w · l · hw · hl · oran · h · hwN · hlN · hwTp · hlSl · *Bitti · *Izleniyor · *Void · izleniyor · brüt/ücret/net pilotla birebir', () => {
    const defterler = V.defterler.filter((d: Herhangi) => d.stats)
    expect(defterler).toHaveLength(5)
    for (const d of defterler) {
      const { turlar, izlemeler } = defter(d, true)
      const k = p12Karne(S, turlar, izlemeler)
      const s = d.stats
      expect([d.ad, k.n, k.w, k.l, k.h, k.hwN, k.hlN, k.hwTp, k.hlSl, k.hwBitti, k.hlBitti, k.hwIzleniyor, k.hlIzleniyor, k.hwVoid, k.hlVoid, k.izleniyor])
        .toEqual([d.ad, s.n, s.w, s.l, s.h, s.hwN, s.hlN, s.hwTp, s.hlSl, s.hwDone, s.hlDone, s.hwWait, s.hlWait, s.hwVoid, s.hlVoid, s.wait])
      for (const [a, b] of [[k.hw, s.hw], [k.hl, s.hl], [k.oran, s.ratio]] as const) {
        if (b === null) expect([d.ad, a]).toEqual([d.ad, null])
        else yakin(a!, b)
      }
      expect(Math.abs(k.netP1x - isaretliP1x(s.net))).toBeLessThanOrEqual(10)
      expect(Math.abs(k.ucretP1x - isaretliP1x(s.fee))).toBeLessThanOrEqual(20)
      expect(Math.abs(k.brutP1x - isaretliP1x(s.gross))).toBeLessThanOrEqual(20)
      expect([k.kalan, k.void, k.turlar.map((x) => x.i)]).toEqual([0, 0, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]])
      expect('puan' in k).toBe(false) // d1 K3
    }
  })

  it('izleme sürerken: hand turu sonra null → *Izleniyor + izleniyor (VOID ayrı, paydaya girmez); defter `sonra` yalnız HAND turda', () => {
    const d = V.defterler[0]
    const { turlar, izlemeler } = defter(d, false)
    const k = p12Karne(S, turlar, izlemeler)
    expect([k.hwIzleniyor + k.hlIzleniyor, k.izleniyor, k.hwBitti + k.hlBitti]).toEqual([k.h, k.h, 0])
    // VOID'i elle KAZANÇ turunun izlemesine ver (iki taraf da ayrı sınanır)
    const kazancT1 = turlar.find((x) => x.sonuc!.res === 'HAND' && x.netP1x! > 0)!.sonuc!.t1
    const voidli = izlemeler.map((z: Herhangi) => (z.t1Ms === kazancT1 ? { ...z, sonra: 'VOID', sonraMs: 1 } : z))
    const kv = p12Karne(S, turlar, voidli)
    expect([kv.hwVoid, kv.hlVoid, kv.izleniyor, kv.hwBitti + kv.hlBitti, kv.hwIzleniyor, kv.hlIzleniyor]).toEqual([1, 0, k.h - 1, 0, k.hwN - 1, k.hlN]) // VOID izleniyor sayılmaz
    for (const x of k.turlar) if (x.res !== 'HAND') expect([x.sonra, x.sonraMs]).toEqual([null, null])
    const elle = k.turlar.filter((x) => x.res === 'HAND')
    expect(k.sonTur).toMatchObject({ i: elle[elle.length - 1]!.i, res: 'HAND', sonra: null, sonraMs: null })
  })

  it('HAND turunun izlemesi yoksa karne kurulmaz (KAPANDI + izleme aynı işlemde; sessiz «izleniyor» yok)', () => {
    const d = V.defterler[0]
    const { turlar } = defter(d, false)
    expect(() => p12Karne(S, turlar, [])).toThrow(RangeError)
  })

  it('⚑ sınır (540 §5 (1), vektörde değil): net tam 0 KAYIP sayılır', () => {
    const t = (net: number, t0: number, t1: number): TpSlTurOzeti => ({ durum: 'KAPANDI', oyuncuKarari: true, netP1x: net, sonuc: { res: 'TP', t0, t1, sureS: (t1 - t0) / 1000, brutP1x: net, ucretP1x: 0 } })
    const k = p12Karne(S, [t(0, 0, 60_000), t(5, 0, 120_000)], [])
    expect([k.w, k.l, k.hw, k.hl, k.oran]).toEqual([1, 1, 120_000, 60_000, 0.5])
  })

  it('oran yalnız hw > 0 ∧ hl != null (NOT-5): hepsi kazanç → null · hepsi kayıp → null; VOID tur sayılır, sayıya girmez; kalan = N − n', () => {
    const t = (net: number, sure: number): TpSlTurOzeti => ({ durum: 'KAPANDI', oyuncuKarari: true, netP1x: net, sonuc: { res: 'SL', t0: 0, t1: sure, sureS: sure / 1000 } })
    expect(p12Karne(S, [t(5, 1000), t(6, 3000)], []).oran).toBeNull()
    expect(p12Karne(S, [t(-5, 1000)], []).oran).toBeNull()
    expect(p12Karne(S, [t(5, 0), t(-5, 1000)], []).oran).toBeNull() // hw = 0
    const k = p12Karne(S, [t(5, 1000), { durum: 'VOID', oyuncuKarari: true, netP1x: null, sonuc: { void: 'veri yok' } }], [])
    expect([k.n, k.void, k.kalan]).toEqual([1, 1, 9])
  })

  it('cümle dalları pilot `sentence` ile birebir (beş gerçek defter; şablon anahtarı + değer); şablon anahtarları p12.json\'da iki dilde', () => {
    const sablon = DERS.metin.en.sonucCumleleri
    for (const d of V.defterler.filter((x: Herhangi) => x.cumle)) {
      const { turlar, izlemeler } = defter(d, true)
      const k = p12Karne(S, turlar, izlemeler)
      const c = p12Cumleleri(k)
      const s = d.stats
      const anahtar = c.map((x) => x.anahtar)
      const a = s.ratio !== null ? ['oran', 'oranSureler'] : s.w === s.n ? ['hepsiKazanc', 'kazancTutma', 'kayipYok'] : ['hepsiKayip', 'kayipTutma', 'kazancYok']
      const b = s.h === 0 ? ['elleYok', 'fiyatKapatti'] : [...(s.hwN ? ['elleKazancTp'] : []), ...(s.hlN ? ['elleKayipSl'] : []), ...(s.wait ? ['train:p12.cumle.izleniyor'] : [])]
      expect([d.ad, anahtar]).toEqual([d.ad, [...a, ...b]])
      for (const x of c) if (!x.anahtar.startsWith('train:')) for (const dil of ['en', 'tr']) expect([x.anahtar, dil, typeof DERS.metin[dil].sonucCumleleri[x.anahtar]]).toEqual([x.anahtar, dil, 'string'])
      // pilot sayıları cümlenin İÇİNDE (EN): oran `toFixed(1)` · hwTp/hwN · hlSl/hlN
      const en = d.cumle.en.join(' ')
      for (const x of c) {
        if (x.anahtar === 'oran') expect(en).toContain(`${(x.degerler.k!.deger as number).toFixed(1)}x as long`)
        if (x.anahtar === 'elleKazancTp') expect(en).toContain(`${x.degerler.tp!.deger} of your ${x.degerler.n!.deger} hand-closed wins`)
        if (x.anahtar === 'elleKayipSl') expect(en).toContain(`${x.degerler.sl!.deger} of your ${x.degerler.n!.deger} hand-closed losses`)
        if (x.anahtar === 'hepsiKazanc' || x.anahtar === 'hepsiKayip') expect(en).toContain(`All ${x.degerler.n!.deger} rounds`)
        for (const v of Object.values(x.degerler)) expect(['sayi', 'sure', 'kat']).toContain(v.tur)
        if (!x.anahtar.startsWith('train:')) for (const ad of Object.keys(x.degerler)) expect(sablon[x.anahtar]).toContain(`{{${ad}}}`)
      }
      if (c[0]!.anahtar === 'oran') expect(c[0]!.degerler.k).toEqual({ tur: 'kat', deger: k.oran, ondalik: 1 }) // TR «2,1 katı»: × yok (Onay 131 DÜZELT-1)
    }
  })

  it('izleniyor dalı (gerçek turda yok, ölçülemedi → sentetik): katalog çoğul satırı `train:p12.cumle.izleniyor` {p1 = izleniyor}; EN one/other, TR one = other', () => {
    expect(V.defterler.find((d: Herhangi) => d.ad === 'izleniyor').olculemedi).toBeTruthy()
    const c = p12Cumleleri({ n: 10, w: 4, hw: 1000, hl: 2000, oran: 2, h: 3, hwN: 1, hlN: 2, hwTp: 0, hlSl: 1, izleniyor: 2 })
    expect(c.map((x) => x.anahtar)).toEqual(['oran', 'oranSureler', 'elleKazancTp', 'elleKayipSl', 'train:p12.cumle.izleniyor'])
    expect(c[4]!.degerler).toEqual({ p1: { tur: 'sayi', deger: 2, ondalik: 0 } })
    const kat = (dil: string) => JSON.parse(fs.readFileSync(path.join(KOK, `src/content/sk/i18n/${dil}/train.json`), 'utf8'))
    const EN = kat('en')
    const TR = kat('tr')
    expect([EN['p12.cumle.izleniyor_one'], EN['p12.cumle.izleniyor_other']]).toEqual(['{{p1}} is still on watch.', '{{p1}} are still on watch.'])
    expect(TR['p12.cumle.izleniyor_one']).toBe(TR['p12.cumle.izleniyor_other'])
    const man = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8')).i18n
    expect(man.cogul['train:p12.cumle.izleniyor']).toBe('p1')
    // EN oran şablonu pilota döndü («0.3x as long»; orkestra 11-07); TR mühürlü «{{k}} katı» (× yok)
    expect([DERS.metin.en.sonucCumleleri.oran, DERS.metin.tr.sonucCumleleri.oran]).toEqual(['You held losing rounds {{k}}x as long as wins.', 'Kayıp turlarını kazançların {{k}} katı tuttun.'])
    expect(p12Cumleleri({ n: 10, w: 4, hw: 1000, hl: 2000, oran: 2, h: 0, hwN: 0, hlN: 0, hwTp: 0, hlSl: 0, izleniyor: 0 }).map((x) => x.anahtar)).toEqual(['oran', 'oranSureler', 'elleYok', 'fiyatKapatti'])
  })

  it('kayıt karnesi: cümle yalnız sefer BITTI\'de; puan yok; izlemeler karne girdisinden', () => {
    const ek = trainKalipKaydi().find((k) => k.id === 'tp-sl-tur')!
    const d = V.defterler[0]
    const { turlar, izlemeler } = defter(d, true)
    const g = (durum: 'ACIK' | 'BITTI') => ({ dersId: 'P12', durum, baslangicP1x: 0, turlar, dersTurlari: turlar, izlemeler: izlemeler.map((z: Herhangi, i: number) => ({ ...z, turSira: i + 1, tp: 1, sl: 1 })) }) as Herhangi
    const acik = ek.karne!(S, g('ACIK')) as Herhangi
    const bitti = ek.karne!(S, g('BITTI')) as Herhangi
    expect([acik.cumle, 'puan' in bitti, bitti.cumle.length > 0]).toEqual([null, false, true])
    expect(bitti.oran).toBe(p12Karne(S, turlar, izlemeler).oran)
  })
})

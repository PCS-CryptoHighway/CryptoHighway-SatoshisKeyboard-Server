/**
 * SK TRAIN · P11 «Fees inside R» — kalıp `tp-sl-tur` P11 dalı, saf (S-P11-2, 2026-11-06)
 * `P11-PLAN-2026-11-06.md` §3 Kural + kabul (a) saf · (b) plan/ücret oranı/eşik/kapanış vektörle birebir · (d2) izleme
 * aralığı '1s' · (d3) görünür plan · (e) önizleme · (f) sonuç alanları · (g) karne · (h) cümle dalları.
 * Vektör: C-P11 `tests/sk/train/vektorler/p11.json` — gerçek BTCUSDT kaydı + pilotun kendi fonksiyonları (`plan` · `minStop` ·
 * `settle` · `stats` · `sentence`). Kanıtı kayıtlı turlar kanıtın TAMAMIYLA, öteki turlar kayıttaki DOKUNAN gerçek işlemle oynar.
 */
import fs from 'fs'
import path from 'path'

import type { Mum } from '../../src/features/market/klines.service'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import { BellekTurMotoru, TrainHatasi, type BellekTur, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import {
  TP_SL_IZLEME_ARALIGI,
  aggTradeOrnegi,
  basaBas,
  isaretliP1x,
  kapanmisAtr,
  ornekMi,
  p01Plani,
  p11AyniUcretSatirlari,
  p11Esik,
  p11GovdeCoz,
  p11KararKur,
  p11Karne,
  p11Onizleme,
  p11Plani,
  p11UcretOrani,
  tpSlGorunurDurum,
  tpSlKalibi,
  type P11Karari,
  type TpSlDurumu,
  type TpSlTurOzeti,
} from '../../src/features/sk-train/kalip/tp-sl-tur'
import { trainIcerigiOku } from '../../src/features/sk-train/icerik.yukleyici'
import { kalipSuresi } from '../../src/features/sk-train/ilerleme.service'
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { p11Cumleleri } from '../../src/features/sk-train/sonuc.cumlesi'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any
const KOK = path.resolve(__dirname, '../..')
const V: Herhangi = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p11.json'), 'utf8'))
const P01V: Herhangi = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p01.json'), 'utf8'))
const DERS: Herhangi = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/train/dersler/p11.json'), 'utf8'))
const S = DERS.sabitler as DersSabitleri
const cent = (usd: number) => isaretliP1x(usd)
const yakin = (a: number, b: number, bagil = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(bagil * Math.max(1, Math.abs(b)))
type Satir = [number, number, number, number, number, number, number]
const mum = (r: Satir): Mum => ({ openTime: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5], closeTime: r[6] })
/** Vektör kanıtı: `['a', T, p, a]` aggTrade (gerçek sıra) · `['m', t, o, h, l, c, v, T]` kapanmış 1m mum. */
const kanitCoz = (x: Herhangi[]): Mum => (x[0] === 'a' ? aggTradeOrnegi({ a: x[3], p: x[2], q: 0, T: x[1] }) : mum(x.slice(1) as Satir))
/** Gerçek 1m mumları (P11 kanıtındaki kapanmış 1m mumlar, tekil) · gerçek 15m mumları (P01 vektörü). */
const M1: Mum[] = [...new Map(V.turlar.flatMap((t: Herhangi) => (t.kanit ?? []).filter((x: Herhangi[]) => x[0] === 'm').map((x: Herhangi[]) => [x[1], mum(x.slice(1) as Satir)]))).values()]
  .sort((a: Herhangi, b: Herhangi) => a.openTime - b.openTime) as Mum[]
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

/** Vektör turunu motorla oyna: canlı giriş → kanıt (kayıtlıysa tamamı, değilse dokunan gerçek işlem) → KAPANDI. */
function oyna(t: Herhangi): BellekTur {
  let simdi = t.giris.zamanMs + 400
  const motor = new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [tpSlKalibi] })
  const sefer = motor.seferAc({ userId: 'u1', dersId: 'P11', icerikSurumu: 1, baslangicP1x: 0, hedefTur: 10, sabitler: S })
  const karar: P11Karari = { ders: 'P11', iv: t.iv, slAtr: t.slAtr, tpAtr: 2 * t.slAtr, atr: t.atr.deger, atrMumMs: t.atr.sonMumMs, atrMumSayisi: t.atr.mumSayisi, atrAraligi: t.iv }
  const tur = motor.turAc({ seferId: sefer.id, kalip: 'tp-sl-tur', karar, canli: { sembol: 'BTCUSDT', fiyat: t.giris.fiyat, zamanMs: t.giris.zamanMs }, idemKey: `i-${t.ad}`, oyuncuKarari: true })
  const d = t.cikis.dokunan
  const kanit = (t.kanit ? (t.kanit as Herhangi[][]).map(kanitCoz) : [aggTradeOrnegi({ a: d.a, p: d.p, q: 0, T: d.T })]).sort(
    (a: Mum, b: Mum) => a.openTime - b.openTime || (ornekMi(a) && ornekMi(b) ? a.sira - b.sira : 0),
  )
  simdi = kanit[kanit.length - 1]!.closeTime + 5_000
  motor.mumlariIsle(tur.id, kanit)
  return motor.turlar.get(tur.id)!
}
const OYNANAN = new Map<string, BellekTur>(V.turlar.map((t: Herhangi) => [t.ad, oyna(t)]))
const ozet = (b: BellekTur): TpSlTurOzeti => ({ durum: b.durum, oyuncuKarari: true, netP1x: b.netP1x, sonuc: b.sonuc })

describe('P11 · sabitler ve eski build güvenliği (§3 ders 9)', () => {
  it('p11.json sabitleri pilotla aynı; TP_SL_* · FLAG_MS · SERIES · SYMS yok', () => {
    const p = V.pilotSabitleri
    expect([S.FEE!.deger, S.RISK!.deger, S.N!.deger, S.TP_KAT!.deger, S.IV!.deger, S.IVLER!.deger]).toEqual([p.FEE, p.RISK, p.N, p.K, p.IV, p.IVLER.join(',')])
    expect([S.STOP_MIN!.deger, S.STOP_MAX!.deger, S.STOP_ADIM!.deger, S.STOP_VARSAYILAN!.deger]).toEqual([p.kaydirici.min, p.kaydirici.max, p.kaydirici.adim, p.kaydirici.varsayilan])
    for (const ad of ['TP_SL_MIN', 'TP_SL_MAX', 'TP_SL_ADIM', 'TP_SL_VARSAYILAN', 'FLAG_MS', 'SERIES', 'SYMS']) expect([ad, ad in S]).toEqual([ad, false])
  })
  it('sefer tanımı P11 (oyuncu açar, N kapanan tur, aralık IV); kart süresi null — mum oyuncunun seçimi (S-P11-1 kancası, gerçek ders)', () => {
    const ek = trainKalipKaydi().find((k) => k.id === 'tp-sl-tur')!
    expect(ek.seferTanimi!(S, 'P11')).toEqual({ baslangicP1x: 0, hedefTur: 10, aralik: '15m', sembol: 'BTCUSDT' })
    expect(ek.sunucuAcar!(S)).toBe(false)
    expect(kalipSuresi(trainIcerigiOku().dersler.get('P11')!)).toBeNull()
  })
})

describe('P11 · plan · ücret oranı · eşik — pilot `plan` / `minStop` birebir (b)', () => {
  it('8 plan satırı (2 mum × 4 stop): p11Plani = p01Plani(TP_KAT·b, b) = pilot `plan`; ÜCRET ÷ R = fSl ÷ RISK', () => {
    expect(V.planlar).toHaveLength(8)
    for (const r of V.planlar) {
      const pl = p11Plani(S, r.plan.entry, r.plan.atr, r.slAtr)
      expect(pl).toEqual(p01Plani(S, r.plan.entry, r.plan.atr, 2 * r.slAtr, r.slAtr))
      for (const k of ['tp', 'sl', 'qty', 'gTp', 'fTp', 'nTp', 'gSl', 'fSl', 'nSl'] as const) yakin(pl[k], r.plan[k])
      yakin(p11UcretOrani(S, pl), r.plan.fr)
      yakin(pl.nSl, -100) // SL'de net tam −RISK (seviyeden dolumda)
    }
  })

  it('eşik = pilot `minStop` (basaBas DEĞİL: onun TP_KAT\'ta biri); %1 altı TP net eksi · sınır 0 · %1 üstü artı (işaret, P1X ±1)', () => {
    for (const e of V.esikler) {
      const g = V.girisOrnegi.giris.fiyat
      const es = p11Esik(S, g, e.atr)
      yakin(es.d, e.esik.d)
      yakin(es.p, e.esik.p)
      yakin(es.x!, e.esik.x)
      yakin(basaBas(0.001, g, 1, e.atr).d, e.basaBasD)
      yakin(es.d * 2, e.basaBasD) // eşik × TP_KAT = TP'nin brüt başa baş hareketi
      for (const s of e.sinama) {
        const nTp = p11Plani(S, g, e.atr, s.slAtr).nTp
        if (s.isaret === 0) expect(Math.abs(cent(nTp))).toBeLessThanOrEqual(1)
        else expect([s.carpan, Math.sign(nTp)]).toEqual([s.carpan, s.isaret])
      }
    }
    expect(p11Esik(S, 80_000, null).x).toBeNull()
  })

  it('«aynı ücret» satırları AYNI_UCRET sırasıyla; pilotun tablosu (canlı fiyat × iki ATR) birebir', () => {
    expect(p11AyniUcretSatirlari(S)).toEqual([{ iv: '1m', slAtr: 1 }, { iv: '1m', slAtr: 3 }, { iv: '15m', slAtr: 1 }, { iv: '15m', slAtr: 3 }])
    const g = V.girisOrnegi.giris.fiyat
    for (const r of V.ayniUcret) {
      const pl = p11Plani(S, g, V.girisOrnegi.atr[r.iv].deger, r.slAtr)
      yakin(((g - pl.sl) / g) * 100, r.stopYuzde)
      yakin(p11UcretOrani(S, pl), r.ucretOrani)
      yakin(pl.nTp, r.hedefNet)
    }
    expect(() => p11AyniUcretSatirlari({ ...S, AYNI_UCRET: { deger: '5m:1', kaynakIzi: 'X' } })).toThrow(RangeError)
  })
})

describe('P11 · kapılar 5–8 (§3 sırası; 1–4 motorda, DB testinde)', () => {
  it('5 strict (tpAtr → 400) · 6 LISTE_DISI · 7 IZGARA_DISI · 8 ATR yok → 409 MARKET_OFFLINE; her biri öncekiler geçerken', () => {
    expect(hata(() => p11GovdeCoz(S, { iv: '1m', slAtr: 1, tpAtr: 2 }))).toMatchObject({ kod: 'INVALID_DECISION', http: 400 })
    expect(hata(() => p11GovdeCoz(S, { iv: '5m', slAtr: 1 }))).toMatchObject({ kod: 'INVALID_DECISION', ayrinti: { neden: 'LISTE_DISI' } })
    expect(hata(() => p11GovdeCoz(S, { iv: '1m', slAtr: 0.6 }))).toMatchObject({ kod: 'INVALID_DECISION', ayrinti: { neden: 'IZGARA_DISI' } })
    expect(hata(() => p11GovdeCoz(S, { iv: '1m', slAtr: 3.25 }))).toMatchObject({ ayrinti: { neden: 'IZGARA_DISI' } })
    // sıra: hem iv hem slAtr bozuksa önce LISTE_DISI
    expect(hata(() => p11GovdeCoz(S, { iv: '5m', slAtr: 0.6 }))).toMatchObject({ ayrinti: { neden: 'LISTE_DISI' } })
    expect(p11GovdeCoz(S, { iv: '15m', slAtr: 0.5 })).toEqual({ iv: '15m', slAtr: 0.5 })
    expect(hata(() => p11KararKur(S, { iv: '1m', slAtr: 1 }, M1.slice(0, 5), M1[M1.length - 1]!.closeTime + 1))).toMatchObject({ kod: 'MARKET_OFFLINE' })
  })

  it('(d) ATR seçili mumun KAPANMIŞ mumlarından: 1m karar 1m Wilder, 15m karar 15m Wilder; tpAtr = TP_KAT × stop', () => {
    const t1 = M1[M1.length - 1]!.closeTime + 1
    const k1 = p11KararKur(S, { iv: '1m', slAtr: 1.5 }, M1, t1)
    expect(k1).toMatchObject({ ders: 'P11', iv: '1m', atrAraligi: '1m', tpAtr: 3, atr: kapanmisAtr(M1, t1, 14)!.atr })
    const t15 = M15[M15.length - 1]!.closeTime + 1
    const k15 = p11KararKur(S, { iv: '15m', slAtr: 1 }, M15, t15)
    expect(k15).toMatchObject({ iv: '15m', atrAraligi: '15m', tpAtr: 2, atr: kapanmisAtr(M15, t15, 14)!.atr })
    expect(k1.atr).not.toBe(k15.atr)
    // kalıbın dogrula'sı: tpAtr TP_KAT × stop değilse ya da mum ATR aralığıyla uyuşmazsa 400
    expect(tpSlKalibi.dogrula(S, k1)).toEqual(k1)
    expect(hata(() => tpSlKalibi.dogrula(S, { ...k1, tpAtr: 2 }))).toMatchObject({ kod: 'INVALID_DECISION' })
    expect(hata(() => tpSlKalibi.dogrula(S, { ...k1, atrAraligi: '15m' }))).toMatchObject({ ayrinti: { neden: 'LISTE_DISI' } })
  })
})

describe('P11 · tur: aralık 1s · görünür durum · kapanış (b)(d2)(d3)(f)', () => {
  it('96 gerçek tur: aralık "1s" (d2 Y2), çıkış pilot `settle` ile aynı (net P1X birebir, brüt ±1); sonuç iv · ucretOrani · stopYuzde', () => {
    expect(V.turlar).toHaveLength(96)
    for (const t of V.turlar) {
      const b = OYNANAN.get(t.ad)!
      expect([t.ad, b.aralik, b.durum, b.sonuc!.res, b.sonuc!.cikis]).toEqual([t.ad, TP_SL_IZLEME_ARALIGI, 'KAPANDI', t.cikis.neden, t.cikis.fiyat])
      expect([t.ad, b.netP1x]).toEqual([t.ad, cent(t.sonuc.pnl)])
      expect(Math.abs((b.sonuc!.brutP1x as number) - cent(t.sonuc.gross))).toBeLessThanOrEqual(1)
      // pilot `kural` adları → Server adları: TP seviyeden (`seviye`), SL tetikleyen işlemden (`islem` → `ornek`, KARAR 42 c)
      expect(b.sonuc).toMatchObject({ ders: 'P11', iv: t.iv, b: t.slAtr, a: 2 * t.slAtr, cikisFiyatiKurali: { seviye: 'seviye', islem: 'ornek' }[t.cikis.kural as string], cikisMs: t.cikis.ms })
      expect(Math.abs((b.sonuc!.ucretOrani as number) - t.sonuc.frx)).toBeLessThanOrEqual(1e-4) // P1X yuvarlaması (ücretler cent)
      expect(b.sonuc!.ucretOrani).toBe((b.sonuc!.ucretP1x as number) / 10_000)
      yakin(b.sonuc!.stopYuzde as number, t.plan.dp)
    }
    // kaymalı SL: −RISK'ten kötü yazılır (seviyeden dolumda tam −RISK)
    const kayma = V.turlar.find((t: Herhangi) => t.sonuc.res === 'SL' && t.sonuc.kayma > 0)
    expect(OYNANAN.get(kayma.ad)!.netP1x!).toBeLessThan(-10_000)
  })

  it('(d3) açık P11 turunun görünür durumu: plan dolu (P01 alanları), iv + ucretOrani = fSl ÷ RISK; P01 · P05 null kalır', () => {
    const t = V.turlar[0]
    const k: P11Karari = { ders: 'P11', iv: t.iv, slAtr: t.slAtr, tpAtr: 2 * t.slAtr, atr: t.atr.deger, atrMumMs: t.atr.sonMumMs, atrMumSayisi: 500, atrAraligi: t.iv }
    const ac = tpSlKalibi.ac(S, k, { sembol: 'BTCUSDT', fiyat: t.giris.fiyat, zamanMs: t.giris.zamanMs })
    expect([ac.durum, ac.aralik, (ac.durumVerisi as TpSlDurumu).ders]).toEqual(['ACIK', '1s', 'P11'])
    const g = tpSlGorunurDurum(S, ac.durumVerisi as TpSlDurumu, k, null, true)
    const pl = p11Plani(S, t.giris.fiyat, t.atr.deger, t.slAtr)
    expect(g).toMatchObject({ ders: 'P11', iv: '1m', plan: { hedefNetP1x: cent(pl.nTp), stopNetP1x: cent(pl.nSl) } })
    yakin(g.ucretOrani!, t.plan.fr)
    expect(Object.keys(g.plan!).sort()).toEqual(['basaBas', 'hedefNetP1x', 'rrBrut', 'rrNet', 'stopNetP1x'])
    // P11 turuna tur içi karar yok
    expect(hata(() => tpSlKalibi.kararVer!(S, { ...ac, karar: k, dolumlar: ac.dolumlar } as Herhangi, { secim: 'gir' }, null, t.giris.zamanMs))).toMatchObject({ kod: 'INVALID_DECISION' })
  })
})

describe('P11 · önizleme (e)', () => {
  const simdi = Math.max(M1[M1.length - 1]!.closeTime, M15[M15.length - 1]!.closeTime) + 1
  const canli = { sembol: 'BTCUSDT', fiyat: V.girisOrnegi.giris.fiyat, zamanMs: simdi - 500 }
  it('iki ATR + AYNI_UCRET dört satırı + eşik; plan = p11Plani; sayıların hepsi sunucuda', () => {
    const o = p11Onizleme(S, { iv: '1m', slAtr: 2 }, { '1m': M1, '15m': M15 }, canli, simdi)
    const a1 = kapanmisAtr(M1, simdi, 14)!.atr
    const a15 = kapanmisAtr(M15, simdi, 14)!.atr
    const pl = p11Plani(S, canli.fiyat, a1, 2)
    expect(o).toMatchObject({ ders: 'P11', iv: '1m', slAtr: 2, atr: { deger: a1, aralik: '1m' }, plan: { tp: pl.tp, sl: pl.sl, hedefNetP1x: cent(pl.nTp), ucretOrani: p11UcretOrani(S, pl) } })
    expect(o.esik).toEqual(p11Esik(S, canli.fiyat, a1))
    expect(o.ayniUcret!.map((r) => [r.iv, r.slAtr])).toEqual([['1m', 1], ['1m', 3], ['15m', 1], ['15m', 3]])
    for (const r of o.ayniUcret!) {
      const p = p11Plani(S, canli.fiyat, r.iv === '1m' ? a1 : a15, r.slAtr)
      expect(r).toEqual({ iv: r.iv, slAtr: r.slAtr, stopYuzde: ((canli.fiyat - p.sl) / canli.fiyat) * 100, ucretOrani: p11UcretOrani(S, p), hedefNetP1x: cent(p.nTp) })
    }
    expect(o.secenekler!.sl.map((x) => x.kat)).toEqual([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3])
    expect(o.kaydirici).toEqual({ min: 0.5, max: 3, adim: 0.25, varsayilan: 1 })
    expect(JSON.stringify(o)).not.toMatch(/"tpAtr"/)
  })
  it('varsayılan IV 15m · stop 1; canlı yok → canlı/plan/eşik/tablo null; seçili mumun ATR\'si yok → atr/plan null, eşik.x null; öteki mum yok → tablo null', () => {
    const v = p11Onizleme(S, {}, { '1m': M1, '15m': M15 }, canli, simdi)
    expect([v.iv, v.slAtr]).toEqual(['15m', 1])
    const c0 = p11Onizleme(S, {}, { '1m': M1, '15m': M15 }, null, simdi)
    expect([c0.canli, c0.plan, c0.esik, c0.ayniUcret, c0.secenekler]).toEqual([null, null, null, null, null])
    expect(c0.atr).not.toBeNull()
    const a0 = p11Onizleme(S, { iv: '15m' }, { '1m': M1, '15m': null }, canli, simdi)
    expect([a0.atr, a0.plan, a0.secenekler, a0.esik!.x, a0.ayniUcret]).toEqual([null, null, null, null, null])
    const b0 = p11Onizleme(S, { iv: '15m' }, { '1m': null, '15m': M15 }, canli, simdi)
    expect([b0.atr !== null, b0.plan !== null, b0.ayniUcret]).toEqual([true, true, null])
    expect(hata(() => p11Onizleme(S, { iv: '5m' }, {}, canli, simdi))).toMatchObject({ ayrinti: { neden: 'LISTE_DISI' } })
    expect(hata(() => p11Onizleme(S, { slAtr: 0.6 }, {}, canli, simdi))).toMatchObject({ ayrinti: { neden: 'IZGARA_DISI' } })
  })
})

describe('P11 · karne + cümle — pilot `stats` / `sentence` (g)(h)', () => {
  const PAY = (m: RegExpMatchArray | null) => (m ?? []).map((x) => Number(x.replace(/\D/g, '')))
  it('üç defter (tp yok · tek mum / eksiye dönen var · iki mum / hepsi kârda · tek mum): karne = pilot stats; cümle dalları pilotun', () => {
    expect(V.defterler.map((x: Herhangi) => x.dal)).toEqual([['tpYok', 'tekMum'], ['ucretleEksi', 'ikiMum'], ['hepsiKarda', 'tekMum']])
    for (const df of V.defterler) {
      const turlar = df.turlar.map((r: Herhangi) => ozet(OYNANAN.get(r.kaynak)!))
      const k = p11Karne([...turlar, { durum: 'VOID', oyuncuKarari: true, netP1x: null, sonuc: { void: 'market-data-unavailable' } }])
      const s = df.stats
      expect([df.ad, k.n, k.tp, k.sl, k.kayip, k.n1m, k.n15m, k.void]).toEqual([df.ad, s.n, s.tp, s.sl, s.lost, s.n1, s.n15, 1])
      expect(k.netP1x).toBe(df.turlar.reduce((a: number, r: Herhangi) => a + cent(r.pnl), 0))
      expect(Math.abs(k.brutP1x - cent(s.gross))).toBeLessThanOrEqual(10)
      for (const [a, b] of [[k.ort, s.fr], [k.ort1m, s.f1], [k.ort15m, s.f15], [k.enDar, s.frMax], [k.enGenis, s.frMin]] as const) {
        if (b === null) expect(a).toBeNull()
        else expect(Math.abs(a! - b)).toBeLessThanOrEqual(1e-4)
      }
      expect(k.turlar.map((x) => [x.i, x.iv, x.res])).toEqual(df.turlar.map((r: Herhangi) => [r.i, r.tf, r.res]))
      const c = p11Cumleleri(k)
      const ilk = df.dal[0] === 'tpYok' ? ['tpYok', 'ikiUcret'] : [df.dal[0]]
      const iki = df.dal[1] === 'ikiMum' ? ['ikiMum1m', 'ikiMum15m'] : ['tekMumOrt', 'enDar', 'enGenis']
      expect(c.map((x) => x.anahtar)).toEqual([...ilk, 'netToplam', ...iki])
      // pilotun yazdığı yüzdeler (pr: × 100, tamsayı) = cümle değerleri
      const yuzdeler = c.flatMap((x) => Object.values(x.degerler).filter((d) => d.tur === 'yuzde').map((d) => Math.round(d.deger as number)))
      expect(yuzdeler).toEqual(PAY(df.cumle.en[1].match(/\d+%/g)))
      expect(c.find((x) => x.anahtar === 'netToplam')!.degerler).toEqual({ net: { tur: 'para', deger: k.netP1x, ondalik: 2 }, fee: { tur: 'para', deger: -k.ucretP1x, ondalik: 2 } })
    }
  })

  it('kayıp sınırı: brüt > 0 ∧ net < 0; net tam 0 kayıp değil · VOID tur sayısına girmez', () => {
    const t = (brut: number, net: number): TpSlTurOzeti => ({ durum: 'KAPANDI', oyuncuKarari: true, netP1x: net, sonuc: { res: 'TP', iv: '1m', brutP1x: brut, ucretP1x: brut - net, ucretOrani: 0.5 } })
    expect(p11Karne([t(100, -1), t(100, 0), t(100, 1)]).kayip).toBe(1)
    expect(p11Karne([t(100, 1), { durum: 'VOID', oyuncuKarari: true, netP1x: null, sonuc: null }])).toMatchObject({ n: 1, void: 1 })
    expect(p11Karne([])).toMatchObject({ n: 0, ort: null, enDar: null, enGenis: null, turlar: [] })
  })

  it('kayıt yolu (tpSlEki.karne): P11 karnesi; cümle YALNIZ sefer BITTI\'de (açık seferde null, iOS bekleme satırı); P01 yolu aynen', () => {
    const ek = trainKalipKaydi().find((k) => k.id === 'tp-sl-tur')!
    const turlar = V.defterler[1].turlar.map((r: Herhangi) => ({ ...ozet(OYNANAN.get(r.kaynak)!), sira: r.i }))
    const acik = ek.karne!(S, { dersId: 'P11', durum: 'ACIK', turlar } as Herhangi) as Herhangi
    const bitti = ek.karne!(S, { dersId: 'P11', durum: 'BITTI', turlar } as Herhangi) as Herhangi
    expect([acik.n, acik.cumle, acik.puan]).toEqual([10, null, null])
    expect(bitti.cumle.map((x: Herhangi) => x.anahtar)).toEqual(['ucretleEksi', 'netToplam', 'ikiMum1m', 'ikiMum15m'])
    expect(bitti).toMatchObject({ kayip: p11Karne(turlar).kayip, ort1m: p11Karne(turlar).ort1m })
  })

  it('cümle şablonları p11.json `sonucCumleleri` ile birebir (her satırın değer anahtarı şablonun tutucuları)', () => {
    const sablon = DERS.metin.en.sonucCumleleri as Record<string, string>
    const k = p11Karne(V.defterler[1].turlar.map((r: Herhangi) => ozet(OYNANAN.get(r.kaynak)!)))
    const k2 = p11Karne(V.defterler[0].turlar.map((r: Herhangi) => ozet(OYNANAN.get(r.kaynak)!)))
    for (const x of [...p11Cumleleri(k), ...p11Cumleleri(k2), ...p11Cumleleri({ ...k, kayip: 0 })]) {
      const tut = [...sablon[x.anahtar]!.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort()
      expect([x.anahtar, Object.keys(x.degerler).sort()]).toEqual([x.anahtar, tut])
    }
  })
})

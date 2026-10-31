/**
 * R3 · Blok 542-c · KARAR 146 — P05 `gorunurDurum.iz.enIyiP` (iz ölçeğinin tepesi; istemci hesaplamaz).
 *
 * Pilot (P05-T030 `izHTML`): `bestSoFar = dir>0 ? max(hiP, p) : min(loP, p)`; `hiP/loP` işaret ANINDA
 * işaret fiyatından başlar (`maybeFlag` `hiP:d.p, loP:d.p`) ve her canlı fiyatla güncellenir (`step`),
 * karardan sonra da. Referans burada pilotun kuralıyla bağımsız kurulur: gerçek P05 vektörünün 1 sn
 * örnekleri fiyatın kendisi, 1m mumlar yön ucu (LONG high · SHORT low; tik yoksa mumun kesin ucu).
 * `zirve`den farkı: işaret öncesi mumların ucu girmez (vektörde her vakada zirveBaslangıc ≠ flagP).
 */
import fs from 'fs'
import path from 'path'

import type { Mum } from '../../src/features/market/klines.service'
import type { CanliFiyat } from '../../src/features/sk-train/kalip.arayuz'
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { P05_SABITLERI, aggTradeOrnegi, canliOrnegi, kanitSirala, ornekMi, tpSlGorunurDurum, tpSlKalibi, type TpSlDurumu } from '../../src/features/sk-train/kalip/tp-sl-tur'
import { TpSlGorunurDurumSemasi } from '../../src/features/sk-train/train.schema'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any
const V = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p05.json'), 'utf8'))
const s = P05_SABITLERI
const kanitCoz = (x: Herhangi[]): Mum =>
  x[0] === 'c' ? canliOrnegi(x[1], x[2]) : x[0] === 'a' ? aggTradeOrnegi({ a: x[3], p: x[2], q: x[4], T: x[1] }) : { openTime: +x[1], open: +x[2], high: +x[3], low: +x[4], close: +x[5], volume: +x[6], closeTime: +x[7] }
const tur = (durum: string, karar: unknown, durumVerisi: TpSlDurumu) =>
  ({ kalip: 'tp-sl-tur', durum, sembol: 'BTCUSDT', aralik: '1s', karar, durumVerisi, acilisMumMs: null, sonIslenenMumMs: null, dolumlar: [], oyuncuKarari: false }) as Herhangi
const acikMi = (d: string) => d === 'BEKLIYOR' || d === 'ACIK'
/** Kalıp kaydı yolu (GET /sefer) — tur durumundan açık/bitmiş. */
const enIyiP = (durum: string, d: TpSlDurumu, canli?: CanliFiyat | null) =>
  (trainKalipKaydi().find((k) => k.id === 'tp-sl-tur')!.gorunurDurum!(s, tur(durum, {}, d), canli) as Herhangi).iz.enIyiP as number | null

interface Oynatma { adimlar: Array<{ durum: string; d: TpSlDurumu; ref: number }>; son: { durum: string; d: TpSlDurumu } }

/** Vakayı kalıp üzerinden tek tek kanıtla oynat; her adımda pilot referansını (hiP/loP) yanında tut. */
function oyna(v: Herhangi): Oynatma {
  const i = v.isaret
  const y = i.dir as 1 | -1
  const karar = { ders: 'P05', isaret: { ...i, zirve: v.zirveBaslangic } }
  const ac = tpSlKalibi.ac(s, karar as Herhangi, null)
  let durum: string = ac.durum
  let d = ac.durumVerisi
  let hiP = i.flagP as number
  let loP = i.flagP as number
  const kat = (f: number) => { hiP = Math.max(hiP, f); loP = Math.min(loP, f) }
  const ref = () => (y > 0 ? hiP : loP)
  const adimlar: Oynatma['adimlar'] = [{ durum, d, ref: ref() }]
  for (const k of kanitSirala(v.kanit.map(kanitCoz))) {
    if (v.karar && d.faz === 'isaret' && k.openTime > v.karar.decT) {
      const a = tpSlKalibi.kararVer!(s, tur(durum, karar, d), { secim: v.karar.secim }, { sembol: i.sembol, fiyat: v.karar.decP, zamanMs: v.karar.decT }, v.karar.decT)
      kat(v.karar.decP)
      ;({ durum } = a)
      d = a.durumVerisi
      adimlar.push({ durum, d, ref: ref() })
    }
    const a = tpSlKalibi.ilerlet(s, tur(durum, karar, d), [k])
    if (ornekMi(k) ? k.openTime > i.flagT : k.closeTime > i.flagT) kat(ornekMi(k) ? k.close : y > 0 ? k.high : k.low)
    durum = a.durum
    d = a.durumVerisi
    if (!acikMi(durum)) break
    adimlar.push({ durum, d, ref: ref() })
  }
  return { adimlar, son: { durum, d } }
}

describe('R3 · Blok 542-c · P05 iz `enIyiP` = pilot bestSoFar (gerçek P05 vektörü)', () => {
  for (const v of V.vakalar as Herhangi[]) {
    it(`${v.ad} (${v.isaret.dir > 0 ? 'LONG' : 'SHORT'}, ${v.beklenen.olay}): her açık adımda enIyiP = işaret fiyatından beri yön ucu; bitince null`, () => {
      const o = oyna(v)
      expect(o.adimlar.length).toBeGreaterThan(10)
      expect(o.adimlar[0]!.ref).toBe(v.isaret.flagP)
      for (const [j, a] of o.adimlar.entries()) expect([j, a.d.faz, enIyiP(a.durum, a.d)]).toEqual([j, a.d.faz, a.ref])
      // Bitmiş tur: null (iz noktaları kalır).
      expect(acikMi(o.son.durum)).toBe(false)
      expect(enIyiP(o.son.durum, o.son.d)).toBeNull()
      // Vektör sınırı gerçekten sınar: iz ucu işaret öncesi tepeyi taşımaz (zirve ≠ enIyiP).
      expect(o.adimlar[0]!.d.zirve).toBe(Number(v.zirveBaslangic))
      expect(Number(v.zirveBaslangic)).not.toBe(v.isaret.flagP)
    })
  }

  it('işaret anında enIyiP = flagP (zirve değil); fiyat işaretten öteye gidince onu izler, geri dönünce tepede kalır', () => {
    for (const v of V.vakalar as Herhangi[]) {
      const o = oyna(v)
      const y = v.isaret.dir
      const refler = o.adimlar.map((a) => a.ref)
      expect(refler.every((r, j) => j === 0 || y * (r - refler[j - 1]!) >= 0)).toBe(true) // yalnız lehe ilerler
    }
    // en az bir vakada iz ucu işaret fiyatını geçti (sabit değil)
    expect((V.vakalar as Herhangi[]).some((v) => oyna(v).adimlar.some((a) => a.ref !== v.isaret.flagP))).toBe(true)
  })

  it('karar anının fiyatı (pilot `decide` → `step` aynı p) uca girer: işaretten öte karar → enIyiP = karar fiyatı (gir ve bırak)', () => {
    for (const v of (V.vakalar as Herhangi[]).filter((x) => x.karar)) {
      const i = v.isaret
      const karar = { ders: 'P05', isaret: { ...i, zirve: v.zirveBaslangic } }
      const ac = tpSlKalibi.ac(s, karar as Herhangi, null)
      const p = i.flagP + i.dir * 7.5 // işaret fiyatının lehte ötesi, henüz hiçbir kanıt yok
      for (const secim of ['gir', 'birak']) {
        const a = tpSlKalibi.kararVer!(s, tur('BEKLIYOR', karar, ac.durumVerisi), { secim }, { sembol: i.sembol, fiyat: p, zamanMs: i.flagT + 1_000 }, i.flagT + 1_000)
        expect([v.ad, secim, enIyiP(a.durum, a.durumVerisi)]).toEqual([v.ad, secim, p])
      }
    }
  })

  it('canlı fiyat (pilot `p`): lehteyse tepe olur, aleyhteyse saklı uç kalır; başka sembol / OFFLINE saklı uç', () => {
    const v = (V.vakalar as Herhangi[]).find((x) => x.ad === 'p05-target')!
    const o = oyna(v)
    const a = o.adimlar[o.adimlar.length - 1]!
    const uc = a.ref
    const y = v.isaret.dir
    expect(enIyiP(a.durum, a.d, { sembol: v.isaret.sembol, fiyat: uc + y * 10, zamanMs: 1 })).toBe(uc + y * 10)
    expect(enIyiP(a.durum, a.d, { sembol: v.isaret.sembol, fiyat: uc - y * 10, zamanMs: 1 })).toBe(uc)
    expect(enIyiP(a.durum, a.d, { sembol: 'ETHUSDT', fiyat: uc + y * 10, zamanMs: 1 })).toBe(uc)
    expect(enIyiP(a.durum, a.d, null)).toBe(uc)
    expect(enIyiP(a.durum, a.d)).toBe(uc)
  })

  it('eski kayıt (izUc yok) → null (uydurma yok); bitmiş tur canlı fiyatla da null; şema alanı zorunlu, null serbest', () => {
    const v = (V.vakalar as Herhangi[])[0]
    const o = oyna(v)
    const a = o.adimlar[3]!
    const { izUc: _yok, ...eski } = a.d as Herhangi
    expect(enIyiP(a.durum, eski)).toBeNull()
    expect(enIyiP('KAPANDI', a.d, { sembol: v.isaret.sembol, fiyat: 1, zamanMs: 1 })).toBeNull()
    expect(tpSlGorunurDurum(s, a.d).iz!.enIyiP).toBeNull() // varsayılan: açık sayılmaz
    const g = TpSlGorunurDurumSemasi.parse(tpSlGorunurDurum(s, a.d, null, null, true))
    expect(g.iz!.enIyiP).toBe(a.ref)
    const { enIyiP: _x, ...izsiz } = g.iz!
    expect(TpSlGorunurDurumSemasi.safeParse({ ...g, iz: izsiz }).success).toBe(false)
    expect(TpSlGorunurDurumSemasi.safeParse({ ...g, iz: { ...g.iz, enIyiP: null } }).success).toBe(true)
    expect(TpSlGorunurDurumSemasi.safeParse({ ...g, iz: { ...g.iz, enIyiP: -1 } }).success).toBe(false)
  })
})

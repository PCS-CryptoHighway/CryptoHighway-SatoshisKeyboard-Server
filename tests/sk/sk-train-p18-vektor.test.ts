/**
 * S-P18-2 kabul (b) · K4: C-P18 kline vektörü ↔ `akis` saf ölçü (C-P16 vektör bağı emsali b84139af). Gerçek Binance kline'ı
 * (vektörde saklı), DB'siz. Pilot `measureWin`/`readOf`/`atrFor` ile ürün ölçüsü float-birebir; ölçü yok vakaları null.
 */
import fs from 'fs'
import path from 'path'

import { akisAtr, akisOlc, akisSabitleri, akisTembel, type AkisOkumaKodu } from '../../src/features/sk-train/kalip/akis'
import type { FarkMumu } from '../../src/features/sk-train/mum.service'

type Satir15 = [number, string, string, string] // [açılış, h, l, c]
type Satir1 = [number, string, string, string, string, string, string, number] // [açılış, o, h, l, c, v, tb, n]
interface Vaka {
  id: string; grup: string; sym: string; W: number; k15: Satir15[] | null; k1: Satir1[] | null; pencere: Satir1 | null
  atr: number | null; atr500: number | null; okuma500: AkisOkumaKodu | null; neden: string | null
  urun: null | { o: number; c: number; v: number; alinan: number; satilan: number; atr: number; dX: number; pX: number; okuma: AkisOkumaKodu; serit: Array<[number, number]> }
}
const V = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p18.json'), 'utf8'))
const DERS = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/train/dersler/p18.json'), 'utf8'))
const C = akisSabitleri(DERS.sabitler)
const k15Mum = ([t, h, l, c]: Satir15): FarkMumu => ({ acilisMs: t, o: c, h, l, c, hacim: '0', takerAlis: '0' }) // ATR yalnız h/l/önceki c okur
const k1Mum = ([t, o, h, l, c, v, tb]: Satir1): FarkMumu => ({ acilisMs: t, o, h, l, c, hacim: v, takerAlis: tb })

describe('S-P18-2 · C-P18 vektörü ↔ akis saf ölçü (K4)', () => {
  it('vektör ders sabitleriyle aynı; 53 vaka, her grup var', () => {
    expect(V.sabitler).toEqual(Object.fromEntries(Object.keys(V.sabitler).map((k) => [k, DERS.sabitler[k].deger])))
    expect((V.vakalar as Vaka[]).length).toBe(53)
    expect(new Set((V.vakalar as Vaka[]).map((v) => v.grup))).toEqual(new Set(['okuma', 'esik', 'bir-dk', 'v0', 'atr', 'atr500']))
  })

  it.each((V.vakalar as Vaka[]).map((v) => [v.id, v] as const))('%s', (_id, v) => {
    const k15 = (v.k15 ?? []).map(k15Mum)
    const atr = akisAtr(C, k15, Number(v.W))
    expect(atr).toBe(v.atr)
    const mum15 = v.pencere ? k1Mum(v.pencere) : null
    const ol = akisOlc(C, Number(v.W), mum15, (v.k1 ?? []).map(k1Mum), atr)
    if (v.urun === null) {
      expect([v.neden, ol]).toEqual([v.neden, null])
      return
    }
    expect(ol).not.toBeNull()
    const u = v.urun
    expect([ol!.o, ol!.c, ol!.v, ol!.alinan, ol!.satilan, ol!.atr, ol!.dX, ol!.pX, ol!.okuma]).toEqual([u.o, u.c, u.v, u.alinan, u.satilan, u.atr, u.dX, u.pX, u.okuma])
    expect(ol!.seri.map((x) => [x.dakikaMs, x.birikimli])).toEqual(u.serit)
    if (v.atr500 !== null) expect(v.okuma500).not.toBe(u.okuma) // ATR 500 dilim (mutant) okumayı değiştirir → 100 dilim sınanıyor
  })

  it('turlar: tembel seçim + isabet + kazandı (pilot lazy) birebir', () => {
    for (const t of V.turlar as Array<{ id: string; okumalar: AkisOkumaKodu[]; secimler: AkisOkumaKodu[]; tembel: { read: AkisOkumaKodu; hits: number } | null; isabet: number; kazandi: boolean }>) {
      const tembel = akisTembel(C, t.okumalar)
      const isabet = t.okumalar.filter((o, i) => o === t.secimler[i]).length
      expect([t.id, tembel && { read: tembel.okuma, hits: tembel.isabet }, isabet, !!tembel && isabet > tembel.isabet]).toEqual([t.id, t.tembel && { read: t.tembel.read, hits: t.tembel.hits }, t.isabet, t.kazandi])
    }
  })
})

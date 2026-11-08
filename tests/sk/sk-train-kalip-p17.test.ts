/**
 * TRAIN · S-P17-2 — kalıp `kabul-ret` (P17) kapıları ve kayıt eki. P17-PLAN-2026-11-06 §3 kabul S-P17-2 (b)–(h) + d2.
 * Veri: C-P17 vektörünün GERÇEK mumları (S-donmus-ret seferi: kilit 1h/4h + 1m + işlem kaydı); vektörle birebir sınama
 * `sk-train-p17-vektor.test.ts`te.
 *
 *  B — kilit: okuma zorunlu (400) · ret sırası MAXZ → kapsıyor → yakın → ZIYARET_YOK · seri delikli/kısa/bayat → 409 · ölçüler
 *      kilitte yazılır ve sonra değişmez · TUR_DOLU.
 *  Y — yol: uzanmayan dakikada işlem kaydı istenmez · uzanan dakika mum olarak gelirse kalıp kusuru · E2 gecikmeli kapanış ·
 *      kayıt eksiğinde yalnız uzanan bölge VOID (E1), mum boşluğunda hepsi · sürekliliği bozan dakika null.
 *  T — tur: 3 bölge sonuçlanınca KAPANDI net 0 · üçü VOID → tur VOID · 1–2 VOID → KAPANDI · SINANMADI `dogru` null.
 *  E — ek: kart (`bolge`, atmaz) · görünür durum (şema; sayaç · atr · kayıt bekleniyor) · önizleme (Q1) · karne · süre zili.
 */
import fs from 'fs'
import path from 'path'

import type { Mum } from '../../src/features/market/klines.service'
import { AnlikDegistiHatasi, type CanliFiyat, type DersSabitleri, type TurGorunumu } from '../../src/features/sk-train/kalip.arayuz'
import { wilderAtr } from '../../src/features/sk-train/atr'
import {
  kabulRetCumleGirdisi,
  kabulRetIslemKaydiGerekir,
  kabulRetSerileri,
  kabulRetKalibi,
  kabulRetSabitleri,
  type KabulRetBolgesi,
  type KabulRetKarari,
  type KabulRetTurDurumu,
} from '../../src/features/sk-train/kalip/kabul-ret'
import { kabulRetGorunurDurum, kabulRetOlayCumlesi, kartBolgesi, trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { MUM_GECIKME_MS, aggTradeOrnegi } from '../../src/features/sk-train/mum.service'
import type { IstemciTurBaglami, OnizlemeBaglami } from '../../src/features/sk-train/tur.service'
import { KabulRetGorunurDurumSemasi } from '../../src/features/sk-train/train.schema'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any
const KOK = path.join(__dirname, '../..')
const V = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p17.json'), 'utf8')) as Herhangi
const S = (JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/train/dersler/p17.json'), 'utf8')) as { sabitler: DersSabitleri }).sabitler
const C = kabulRetSabitleri(S)
const DK = 60_000
const EK = trainKalipKaydi().find((k) => k.id === 'kabul-ret')!

const SEF = (V.seferler as Herhangi[]).find((s) => s.bolgeler[0].id === 'S-donmus-ret')
const Z0 = SEF.bolgeler[0]
const L: number = Z0.girdi.kilitMs
const mh = (a: number[]): Mum => ({ openTime: a[0]!, open: a[1]!, high: a[2]!, low: a[3]!, close: a[4]!, volume: a[5]!, closeTime: a[6]! })
const M1H = (SEF.kilitMumlari1h as number[][]).map(mh).filter((m) => m.closeTime < L)
const M4H = (SEF.kilitMumlari4h as number[][]).map(mh).filter((m) => m.closeTime < L)
const havuz = new Map<number, number[]>((V.havuz1m as number[][]).map((r) => [r[0]!, r]))
const mum1m = (g: number): Mum => { const r = havuz.get(g)!; return { openTime: g, open: r[1]!, high: r[2]!, low: r[3]!, close: r[4]!, volume: 0, closeTime: g + DK - 1 } }
const CANLI: CanliFiyat = { sembol: 'BTCUSDT', fiyat: Z0.girdi.kilitFiyat, zamanMs: L }
const ATR: number = Z0.kilit.atr119

/** Fiyata göre `gap` ATR uzakta, `boy` ATR boyunda destek (S) ya da direnç (R) çizimi. */
const cizim = (side: 'S' | 'R', gap: number, boy = 0.25) => {
  const p = CANLI.fiyat
  return side === 'S' ? { a: p - gap * ATR - boy * ATR, b: p - gap * ATR, dokunus: false } : { a: p + gap * ATR, b: p + gap * ATR + boy * ATR, dokunus: false }
}
const ham = (id: string, c: { a: number; b: number; dokunus: boolean }, okuma: 'KABUL' | 'RET' = 'RET', aktif = 0, n = 1, m1 = M1H, m4 = M4H) =>
  ({ id, cizim: c, okuma, baglam: { mumlar1h: m1, mumlar4h: m4, aktif, n } })
const hata = (f: () => unknown) => { try { f() } catch (e) { return { kod: (e as Herhangi).kod, neden: (e as Herhangi).ayrinti?.neden } } return null }

type Tur = { durum: string; durumVerisi: KabulRetTurDurumu; sonIslenenMumMs: number | null }
const gor = (t: Tur) => t as unknown as TurGorunumu<KabulRetKarari, KabulRetTurDurumu>
function ac(...zs: Array<{ id: string; c: { a: number; b: number; dokunus: boolean }; okuma?: 'KABUL' | 'RET' }>): Tur {
  const a = kabulRetKalibi.ac(S, kabulRetKalibi.dogrula(S, ham(zs[0]!.id, zs[0]!.c, zs[0]!.okuma)), CANLI)
  let t: Tur = { durum: a.durum, durumVerisi: a.durumVerisi, sonIslenenMumMs: null }
  zs.slice(1).forEach((z, i) => {
    const k = kabulRetKalibi.kararVer!(S, gor(t), ham(z.id, z.c, z.okuma, i + 1, i + 2), CANLI, L)
    t = { ...t, durum: k.durum, durumVerisi: k.durumVerisi }
  })
  return t
}

describe('B · kilit', () => {
  it('ret sırası: kapsıyor → yakın (MINGAP) → ZIYARET_YOK; MAXZ hepsinden önce; geçerli çizim kilitlenir ve ölçüler kilitte yazılır', () => {
    const k = (c: ReturnType<typeof cizim>, aktif = 0) => hata(() => kabulRetKalibi.ac(S, kabulRetKalibi.dogrula(S, ham('x', c, 'RET', aktif)), CANLI))
    expect(k({ a: CANLI.fiyat - 10, b: CANLI.fiyat + 10, dokunus: false })).toEqual({ kod: 'INVALID_DECISION', neden: 'FIYATI_KAPSIYOR' })
    expect(k(cizim('S', 0.1))).toEqual({ kod: 'INVALID_DECISION', neden: 'FIYATA_YAKIN' })
    expect(k(cizim('S', 40))).toEqual({ kod: 'INVALID_DECISION', neden: 'ZIYARET_YOK' }) // 40 ATR aşağı: son 119 saatte hiç gelmedi
    expect(k(cizim('S', 40), C.MAXZ)).toEqual({ kod: 'INVALID_DECISION', neden: 'MAXZ' })
    expect(k({ a: CANLI.fiyat - 10, b: CANLI.fiyat + 10, dokunus: false }, C.MAXZ)).toEqual({ kod: 'INVALID_DECISION', neden: 'MAXZ' })
    const t = ac({ id: 'z1', c: cizim('S', 1.2) })
    const z = t.durumVerisi.bolgeler[0]!
    expect([z.st, z.okuma, z.atr, z.lockT, z.lockP, z.dogru, z.ol.ziyaret >= 1]).toEqual(['wait', 'RET', ATR, L, CANLI.fiyat, null, true])
  })

  it('okuma zorunlu ve yalnız KABUL/RET; kilit ölçüsü istemciden gelemez (400, eki)', async () => {
    const b = { karar: { cizim: cizim('S', 1.2) } } as unknown as IstemciTurBaglami
    for (const karar of [{ cizim: cizim('S', 1.2) }, { cizim: cizim('S', 1.2), okuma: 'acc' }, { cizim: cizim('S', 1.2), okuma: 'RET', ol: { fitil: 1 } }]) {
      await expect(EK.istemciTurAc!({ ...b, karar } as IstemciTurBaglami)).rejects.toMatchObject({ kod: 'INVALID_DECISION' })
    }
    expect(() => EK.istemciKarari!({})).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
  })

  it('seri: 1h kısa (≤ 20), delikli ya da 4h yok → 409 MARKET_OFFLINE; bayat seri (canlı saatten önceki saat değil) → 409', () => {
    expect(hata(() => kabulRetKalibi.dogrula(S, ham('x', cizim('S', 1.2), 'RET', 0, 1, M1H.slice(-20))))).toEqual({ kod: 'MARKET_OFFLINE', neden: 'MUM_EKSIK' })
    const delik = [...M1H.slice(0, 50), ...M1H.slice(51)]
    expect(hata(() => kabulRetKalibi.dogrula(S, ham('x', cizim('S', 1.2), 'RET', 0, 1, delik)))).toEqual({ kod: 'MARKET_OFFLINE', neden: 'MUM_EKSIK' })
    expect(hata(() => kabulRetKalibi.dogrula(S, ham('x', cizim('S', 1.2), 'RET', 0, 1, M1H, [...M4H.slice(0, 10), ...M4H.slice(11)])))).toEqual({ kod: 'MARKET_OFFLINE', neden: 'MUM_EKSIK' })
    const k = kabulRetKalibi.dogrula(S, ham('x', cizim('S', 1.2)))
    expect(hata(() => kabulRetKalibi.ac(S, k, { ...CANLI, zamanMs: L + 2 * 3_600_000 }))).toEqual({ kod: 'MARKET_OFFLINE', neden: 'MUM_EKSIK' })
    expect(hata(() => kabulRetKalibi.ac(S, k, null))).toEqual({ kod: 'MARKET_OFFLINE', neden: undefined })
  })

  it('ATR penceresi tam NK (119): daha uzun seri gelse de son 119 kapanmış 1h (d1 K1; 120 farklı sonuç verir)', () => {
    // Seferlerin kilit pencereleri birleşince kesintisiz gerçek 1h dizisi (C-P17); 119'dan uzun girdi.
    const u = new Map<number, Mum>()
    for (const sf of V.seferler as Herhangi[]) for (const a of sf.kilitMumlari1h as number[][]) if (a[6]! < sf.bolgeler[0].girdi.kilitMs) u.set(a[0]!, mh(a))
    const hepsi = [...u.values()].sort((a, b) => a.openTime - b.openTime)
    let bas = hepsi.length - 1
    while (bas > 0 && hepsi[bas]!.openTime === hepsi[bas - 1]!.closeTime + 1 && hepsi.length - bas < 150) bas--
    const uzun = hepsi.slice(bas)
    expect(uzun.length).toBeGreaterThanOrEqual(C.NK + 1)
    const atr = kabulRetSerileri(C, uzun, M4H).atr
    expect(atr).toBe(wilderAtr(uzun.slice(-C.NK), C.ATRN))
    expect(atr).not.toBe(wilderAtr(uzun.slice(-(C.NK + 1)), C.ATRN))
  })

  it('4h tazelik ayrı kapı: 1h taze ama son kapanmış 4h eksikse (bayat) → 409', () => {
    const k = kabulRetKalibi.dogrula(S, ham('x', cizim('S', 1.2), 'RET', 0, 1, M1H, M4H.slice(0, -1)))
    expect(hata(() => kabulRetKalibi.ac(S, k, CANLI))).toEqual({ kod: 'MARKET_OFFLINE', neden: 'MUM_EKSIK' })
  })

  it('tur 3 bölgede dolu: 4. bölge TUR_DOLU; aynı id ikinci kez no-op', () => {
    const t = ac({ id: 'a', c: cizim('S', 1.2) }, { id: 'b', c: cizim('S', 0.8) }, { id: 'c', c: cizim('S', 0.5) })
    expect(t.durumVerisi.bolgeler.map((z) => [z.n, z.round])).toEqual([[1, 1], [2, 1], [3, 1]])
    expect(hata(() => kabulRetKalibi.kararVer!(S, gor(t), ham('d', cizim('R', 2), 'RET', 0, 4), CANLI, L))).toEqual({ kod: 'INVALID_DECISION', neden: 'TUR_DOLU' })
    expect(kabulRetKalibi.kararVer!(S, gor(t), ham('b', cizim('S', 0.8), 'RET', 2, 2), CANLI, L).durumVerisi).toBe(t.durumVerisi)
  })

  it('X58: bayat bağlam (kilit dışı okunmuş aktif/n) → AnlikDegistiHatasi (motor tazeden kurar), RangeError/500 değil; taze bağlam kabul', () => {
    const t = ac({ id: 'a', c: cizim('S', 1.2) }) // 1 bölge, n=1, açık
    const ver = (aktif: number, n: number) => () => kabulRetKalibi.kararVer!(S, gor(t), ham(`x58-${aktif}-${n}`, cizim('R', 2), 'RET', aktif, n), CANLI, L)
    // ikisi birden bayat (ilk bölge yazılmadan okunmuş anlık) · yalnız sıra alınmış · yalnız açık sayı eski
    for (const [aktif, n] of [[0, 1], [1, 1], [0, 2]] as const) {
      let yakalanan: unknown = null
      try { ver(aktif, n)() } catch (e) { yakalanan = e }
      expect([aktif, n, (yakalanan as Error | null)?.constructor]).toEqual([aktif, n, AnlikDegistiHatasi])
    }
    expect(ver(1, 2)().durumVerisi.bolgeler.map((z) => z.n)).toEqual([1, 2])
  })
})

describe('Y · yol', () => {
  const [bas, son] = SEF.aralik1m as [number, number]
  it('uzanmayan dakikada işlem kaydı istenmez (istek sayısı = pilot dakikaları); uzanan dakika mum olarak gelirse kalıp kusuru', () => {
    const t = ac({ id: Z0.id, c: { a: Z0.girdi.y0, b: Z0.girdi.y1, dokunus: false } })
    const istek: number[] = []
    for (let g = bas; g <= son; g += DK) if (kabulRetIslemKaydiGerekir(S, t.durumVerisi, mum1m(g))) { istek.push(g); break }
    expect(`${istek[0]}-${istek[0]! + DK - 1}`).toBe(SEF.islemDakikalari[0])
    let u = t
    for (let g = bas; g < istek[0]!; g += DK) { const a = kabulRetKalibi.ilerlet(S, gor(u), [mum1m(g)]); u = { ...u, durumVerisi: a.durumVerisi, sonIslenenMumMs: g } }
    expect(() => kabulRetKalibi.ilerlet(S, gor(u), [mum1m(istek[0]!)])).toThrow(/işlem kaydı gereken dakika/)
    expect(() => kabulRetKalibi.ilerlet(S, gor(u), [mum1m(istek[0]! + DK)])).toThrow(/1m mum boşluğu/)
  })

  it('işlem kaydı sorusu: kilit dakikası (kilitten sonrası yoksa) ve süresi dolmuş bölge kayıt istemez (dakika başı önce uygulanır)', () => {
    const t = ac({ id: Z0.id, c: { a: Z0.girdi.y0, b: Z0.girdi.y1, dokunus: false } })
    const g = Number((SEF.islemDakikalari[0] as string).split('-')[0])
    const ile = (lockT: number) => ({ ...t.durumVerisi, bolgeler: t.durumVerisi.bolgeler.map((z) => ({ ...z, lockT })) })
    expect(kabulRetIslemKaydiGerekir(S, t.durumVerisi, mum1m(g))).toBe(true)
    expect(kabulRetIslemKaydiGerekir(S, ile(g + DK - 1), mum1m(g))).toBe(false) // dakika kilitte bitiyor: kilitten sonra işlem yok
    expect(kabulRetIslemKaydiGerekir(S, ile(g - C.EXPIRE - DK), mum1m(g))).toBe(false) // dakika başında SINANMADI
  })

  it('ilk mum kapısı: motor ilk mumu açılış dakikasından verir — kilit dakikası ya da hemen sonrası; sonrasıysa kilit o dakikanın başına kayar (işlenmemiş saniye «kilitten sonra» sayılmaz); daha ilerisi süreksizlik', () => {
    const t = ac({ id: 'a', c: cizim('S', 1.2) })
    const ortaKilit: Tur = { ...t, durumVerisi: { ...t.durumVerisi, bolgeler: t.durumVerisi.bolgeler.map((z) => ({ ...z, lockT: L - 30_000 })) } }
    const kilitDk = Math.floor((L - 30_000) / DK) * DK
    expect(kabulRetKalibi.ilerlet(S, gor(ortaKilit), [mum1m(kilitDk)]).durumVerisi.bolgeler[0]!.lockT).toBe(L - 30_000)
    expect(kabulRetKalibi.ilerlet(S, gor(ortaKilit), [mum1m(kilitDk + DK)]).durumVerisi.bolgeler[0]!.lockT).toBe(kilitDk + DK - 1)
    expect(() => kabulRetKalibi.ilerlet(S, gor(ortaKilit), [mum1m(kilitDk + 2 * DK)])).toThrow(/kilit dakikasının mumu yok/)
    expect(kabulRetKalibi.kismiVoid!(S, gor(ortaKilit), 'VERI_YOK', { eksikMumMs: kilitDk + 2 * DK })).toBeNull()
  })

  it('kayıt eksiği (eksikMum): yalnız o dakikaya uzanan bölge VOID, uzanmayan bekler; mum boşluğunda (eksikMum yok) hepsi VOID; süreksiz dakika null', () => {
    const t0 = ac({ id: 'yakin', c: { a: Z0.girdi.y0, b: Z0.girdi.y1, dokunus: false } }, { id: 'uzak', c: cizim('R', 3) })
    let u = t0
    let g = bas
    for (; !kabulRetIslemKaydiGerekir(S, u.durumVerisi, mum1m(g)); g += DK) { const a = kabulRetKalibi.ilerlet(S, gor(u), [mum1m(g)]); u = { ...u, durumVerisi: a.durumVerisi, sonIslenenMumMs: g } }
    const m = mum1m(g)
    const k = kabulRetKalibi.kismiVoid!(S, gor(u), 'VERI_YOK', { eksikMumMs: g, eksikMum: { o: m.open, h: m.high, l: m.low, c: m.close }, kaynak: 'aggTrades' })!
    expect(k.sonIslenenMumMs).toBe(g)
    expect(k.adim.durumVerisi.bolgeler.map((z) => [z.id, z.st, z.resT ?? null])).toEqual([['yakin', 'void', g + DK - 1], ['uzak', 'wait', null]])
    expect(k.adim.durum).toBe('ACIK')
    const k2 = kabulRetKalibi.kismiVoid!(S, gor(u), 'VERI_YOK', { eksikMumMs: g })!
    expect(k2.adim.durumVerisi.bolgeler.map((z) => z.st)).toEqual(['void', 'void'])
    expect(kabulRetKalibi.kismiVoid!(S, gor(u), 'VERI_YOK', { eksikMumMs: g + DK })).toBeNull()
    expect(kabulRetKalibi.kismiVoid!(S, gor(u), 'VERI_YOK', { eksikMumMs: g, eksikMum: { o: 1 } })).toBeNull()
  })

  it('E2: işlem kaydıyla oynatılan saat sonu dakikasında 1sa kapanışı sonraki girdide gecikmeli ve eksiksiz uygulanır (kapanış = son işlem)', () => {
    const z = (V.seferler as Herhangi[]).find((s) => s.bolgeler[0].id === 'saat-sonu-degme')
    const dk = Number((z.islemDakikalari[0] as string).split('-')[0])
    expect((dk + DK) % C.IVMS).toBe(0) // gerçekten saatin son dakikası
    const islem = V.islemler[z.islemDakikalari[0]] as number[]
    const sonFiyat = islem[islem.length - 1]!
    const saat1h = (V.havuz1h as number[][]).find((h) => h[6] === dk + DK - 1)!
    expect(sonFiyat).toBe(saat1h[4]) // Binance 1sa kapanışı = saatin son işlemi
  })
})

describe('T · tur sonu', () => {
  const bitir = (zs: KabulRetBolgesi[], st: Array<KabulRetBolgesi['st']>): KabulRetTurDurumu =>
    ({ bolgeler: zs.map((z, i) => ({ ...z, st: st[i]!, resT: L + 1000 * (i + 1), voidNeden: st[i] === 'void' ? 'VERI_YOK' : undefined })), sonFiyat: null, sonFiyatMs: null, kapanisSaati: null, dakikaMs: null, kilitAtr: null })
  const t3 = ac({ id: 'a', c: cizim('S', 1.2) }, { id: 'b', c: cizim('S', 0.8), okuma: 'KABUL' }, { id: 'c', c: cizim('S', 0.5) })
  const son = (d: KabulRetTurDurumu) => {
    // Bir mum ver (uzanmayan, sonuçlanmış bölgeler yol istemez) → adımın tur sonucu.
    return kabulRetKalibi.ilerlet(S, gor({ durum: 'ACIK', durumVerisi: d, sonIslenenMumMs: null }), [mum1m(Math.floor(L / DK) * DK)])
  }
  it('üç bölge sonuçlanınca KAPANDI (net 0, dolum yok); üçü VOID → tur VOID; 1–2 VOID → KAPANDI', () => {
    const k = son(bitir(t3.durumVerisi.bolgeler, ['held', 'broken', 'expired']))
    expect([k.durum, k.netP1x, k.dolumlar]).toEqual(['KAPANDI', 0, []])
    expect((k.sonuc as Herhangi).bolgeKayitlari).toHaveLength(3)
    expect(son(bitir(t3.durumVerisi.bolgeler, ['void', 'void', 'void'])).durum).toBe('VOID')
    expect(son(bitir(t3.durumVerisi.bolgeler, ['void', 'held', 'void'])).durum).toBe('KAPANDI')
    expect(son(bitir(t3.durumVerisi.bolgeler.slice(0, 2), ['held', 'held'])).durum).toBe('ACIK') // 3 bölge dolmadan kapanmaz
  })
  it('doğru okuma: RET ∧ DÖNDÜ · KABUL ∧ (GEÇTİ ∨ TEPKİSİZ) doğru; SINANMADI/VOID null', () => {
    const k = son(bitir(t3.durumVerisi.bolgeler, ['held', 'broken', 'expired']))
    expect(k.durumVerisi.bolgeler.map((z) => z.dogru)).toEqual([true, true, null])
    const k2 = son(bitir(t3.durumVerisi.bolgeler, ['broken', 'held', 'void']))
    expect(k2.durumVerisi.bolgeler.map((z) => z.dogru)).toEqual([false, false, null])
  })
})

describe('E · kayıt eki', () => {
  it('sefer = 1 tur (P04 emsali); kart P04 `bolge` alanıyla (d2), atmaz', () => {
    expect(EK.seferTanimi!(S, 'P17')).toEqual({ baslangicP1x: 0, hedefTur: 1, aralik: '1h', sembol: 'BTCUSDT' })
    expect(kartBolgesi(EK, S)).toEqual({ aralik: '1h', enCok: 3 })
    expect(kartBolgesi(EK, {} as DersSabitleri)).toBeNull()
    expect([EK.dersTurlariGerekir, EK.sureYalnizYayinda, EK.canliGorunur]).toEqual([true, true, true])
  })

  it('görünür durum şemayla: sayaç · ATR yalnız kilit saatinde · kayıt bekleniyor · olay cümlesi P17 anahtarı (değdi P04 baytı)', () => {
    const t = ac({ id: 'a', c: cizim('S', 1.2) }, { id: 'b', c: cizim('R', 1.5), okuma: 'KABUL' })
    const g = kabulRetGorunurDurum(S, t.durumVerisi, CANLI, null, false)
    expect(KabulRetGorunurDurumSemasi.safeParse(g).success).toBe(true)
    expect([g.sayac, g.atr, g.kayitBekleniyor, g.turYeri]).toEqual([{ acik: 2, puanlanan: 0, dogru: 0, serbest: 1 }, ATR, false, { turNo: 1, yer: 2 }])
    expect(kabulRetGorunurDurum(S, t.durumVerisi, { ...CANLI, zamanMs: L + 3_600_000 }, null, false).atr).toBeNull() // saat döndü
    expect(kabulRetGorunurDurum(S, t.durumVerisi, { ...CANLI, zamanMs: L + 10 * DK }, null, false).kayitBekleniyor).toBe(true)
    const ilkKapanis = Math.floor(L / DK) * DK + DK - 1 // imleç yokken sıradaki = kilit dakikası
    expect(kabulRetGorunurDurum(S, t.durumVerisi, { ...CANLI, zamanMs: ilkKapanis + MUM_GECIKME_MS + 30_000 }, null, false).kayitBekleniyor).toBe(false) // pay: 1 dk
    expect(kabulRetGorunurDurum(S, t.durumVerisi, null, null, false).atr).toBeNull()
    const z = t.durumVerisi.bolgeler[0]!
    expect(kabulRetOlayCumlesi({ ...z, st: 'eval', touchP: 100 }, C.K, C.EXPIRE)!.anahtar).toBe('train:p04.olay.degdi')
    expect(['held', 'broken', 'flat', 'expired', 'void'].map((st) => kabulRetOlayCumlesi({ ...z, st: st as Herhangi }, C.K, C.EXPIRE)!.anahtar))
      .toEqual(['train:p17.olay.held', 'train:p17.olay.broken', 'train:p17.olay.flat', 'train:p17.olay.expired', 'train:p17.olay.void'])
    expect(kabulRetOlayCumlesi({ ...z, st: 'expired' }, C.K, C.EXPIRE)!.degerler.p2).toMatchObject({ deger: 72 })
    expect(kabulRetOlayCumlesi(z, C.K, C.EXPIRE)).toBeNull()
  })

  const onizleme = (sorgu: Record<string, unknown>, o: Partial<{ canli: CanliFiyat | null; m1: Mum[] | null; m4: Mum[] | null; acik: Tur | null; sabitler: DersSabitleri }> = {}) =>
    EK.onizleme!({
      dersId: 'P17', sabitler: o.sabitler ?? S, sorgu, simdiMs: L,
      canli: async () => ('canli' in o ? o.canli! : CANLI),
      kapanmisMumlar: async (_s, iv) => (iv === '1h' ? ('m1' in o ? o.m1! : M1H) : ('m4' in o ? o.m4! : M4H)),
      acikTur: async () => (o.acik ? { durum: 'ACIK', durumVerisi: o.acik.durumVerisi } : null),
    } as OnizlemeBaglami) as Promise<Herhangi>

  it('önizleme (Q1): taslak kilitten önce Server\'dan — kıstırılmış aralık + ret nedeni; kilit sebebi sırası OFFLINE → HAZIR_DEGIL → TUR_DOLU', async () => {
    const c = cizim('S', 1.2)
    const p = await onizleme({ a: String(c.a), b: String(c.b), dokunus: '0' })
    expect([p.kilitAcik, p.neden, p.serbest, p.atr, p.taslak.ret, p.taslak.side]).toEqual([true, null, 3, ATR, null, 'S'])
    const tek = await onizleme({ a: String(c.b), b: String(c.b), dokunus: '1' })
    expect(tek.taslak.wAtr).toBeCloseTo(C.TAPH, 9) // dokunuş TAPH boyunda
    expect((await onizleme({ a: String(cizim('S', 40).a), b: String(cizim('S', 40).b), dokunus: '0' })).taslak.ret).toBe('ZIYARET_YOK')
    expect((await onizleme({})).taslak).toBeNull()
    const off = await onizleme({}, { canli: null })
    expect([off.kilitAcik, off.neden, off.atr]).toEqual([false, 'OFFLINE', ATR])
    expect((await onizleme({}, { m1: M1H.slice(-10) })).neden).toBe('HAZIR_DEGIL')
    expect((await onizleme({}, { m4: null })).neden).toBe('HAZIR_DEGIL')
    const dolu = ac({ id: 'a', c: cizim('S', 1.2) }, { id: 'b', c: cizim('S', 0.8) }, { id: 'c', c: cizim('S', 0.5) })
    const pd = await onizleme({ a: String(c.a), b: String(c.b), dokunus: '0' }, { acik: dolu })
    expect([pd.neden, pd.serbest, pd.taslak.ret]).toEqual(['TUR_DOLU', 0, 'TUR_DOLU'])
    await expect(onizleme({ a: '1' })).rejects.toMatchObject({ kod: 'INVALID_DECISION' })
  })

  it('N4 · önizleme: bayat seri (canlı saat serinin bir sonraki saati değil) → HAZIR_DEGIL, taslak yok; MAXZ dalı (MAXZ < tur boyu iken açık bölge sınırı)', async () => {
    const c = cizim('S', 1.2)
    const bayat = await onizleme({ a: String(c.a), b: String(c.b), dokunus: '0' }, { canli: { ...CANLI, zamanMs: L + 2 * 3_600_000 } })
    expect([bayat.kilitAcik, bayat.neden, bayat.atr, bayat.taslak]).toEqual([false, 'HAZIR_DEGIL', null, null])
    // Ürün sabitinde MAXZ = tur boyu (3) → açık 3 bölgede önce TUR_DOLU; dal, MAXZ daha küçük bir dersle sınanır (kalıp sabitten okur).
    const S2 = { ...S, MAXZ: { ...S.MAXZ!, deger: 2 } } as DersSabitleri
    const iki = ac({ id: 'a', c: cizim('S', 1.2) }, { id: 'b', c: cizim('S', 0.8) })
    const m = await onizleme({}, { sabitler: S2, acik: iki })
    expect([m.kilitAcik, m.neden, m.serbest]).toEqual([false, 'MAXZ', 1])
  })

  it('karne: tur (bitmeden turBitmedi) + ders (≥ 3 puanlanmışta cümle, altında null); puan null', () => {
    const t = ac({ id: 'a', c: cizim('S', 1.2) }, { id: 'b', c: cizim('S', 0.8), okuma: 'KABUL' }, { id: 'c', c: cizim('S', 0.5) })
    const zs = t.durumVerisi.bolgeler.map((z, i) => ({ ...z, st: (['held', 'broken', 'flat'] as const)[i]!, dogru: [true, true, false][i]! }))
    const tur = { durum: 'KAPANDI', sonuc: { bolgeKayitlari: zs } }
    const k = EK.karne!(S, { turlar: [tur], dersTurlari: [tur, tur], durum: 'BITTI' } as Herhangi) as Herhangi
    expect(k.puan).toBeNull()
    expect([k.tur.okunan, k.tur.ulasti, k.tur.dogru, k.tur.cumle, k.tur.puan]).toEqual([3, 3, { a: 2, b: 3 }, null, null])
    expect([k.ders.okunan, k.ders.puanlanan, k.ders.dogru, k.ders.cumle.map((c: Herhangi) => c.anahtar).slice(0, 3)]).toEqual([6, 6, { ok: 4, n: 6 }, ['isabet', 'retDondu', 'kabulDonmedi']])
    const acik = { durum: 'ACIK', sonuc: null, durumVerisi: { ...t.durumVerisi, bolgeler: zs.slice(0, 2) } }
    const k2 = EK.karne!(S, { turlar: [acik], dersTurlari: [acik], durum: 'ACIK' } as Herhangi) as Herhangi
    expect([k2.tur.cumle[0].anahtar, k2.ders.dogru, k2.ders.cumle, k2.ders.dogruSayisi]).toEqual(['turBitmedi', null, null, 2])
  })

  it('X59: süre tavanıyla kapanan sefer (SURESI_DOLDU) — tur karnesinde sebep satırı `train:p17.sure.kapandi` (p1 bölge · p2 gün), «tur bitmedi» sözü yok; öteki seferlerde satır yok (P04 · P09 · P10 emsali)', () => {
    const t = ac({ id: 'a', c: cizim('S', 1.2) }, { id: 'b', c: cizim('S', 0.8), okuma: 'KABUL' })
    const zs = t.durumVerisi.bolgeler.map((z, i) => ({ ...z, st: (['held', 'expired'] as const)[i]! }))
    const tur = { durum: 'SURESI_DOLDU', sonuc: { ...EK.sureSonucu!(S, { bolgeler: zs }) } }
    const g = (durum: string) => EK.karne!(S, { turlar: [tur], dersTurlari: [tur], durum } as Herhangi) as Herhangi
    expect(g('SURESI_DOLDU').tur).toMatchObject({
      okunan: 2, cumle: null,
      sureSatiri: { anahtar: 'train:p17.sure.kapandi', degerler: { p1: { tur: 'sayi', deger: 2, ondalik: 0 }, p2: { tur: 'sayi', deger: 14, ondalik: 0 } } },
    })
    expect(g('ACIK').tur).not.toHaveProperty('sureSatiri')
    expect(g('ACIK').tur.cumle[0].anahtar).toBe('turBitmedi')
    expect(g('BITTI').tur).not.toHaveProperty('sureSatiri')
  })

  it('cümle: fitil tam WICKY (%60) fitil grubunda (pilot `>=`); ziyaret tam MANY çok-ziyaret grubunda', () => {
    const t = ac({ id: 'a', c: cizim('S', 1.2) }, { id: 'b', c: cizim('S', 0.8) })
    const [a, b] = t.durumVerisi.bolgeler as [KabulRetBolgesi, KabulRetBolgesi]
    const zs = [{ ...a, st: 'held' as const, ol: { ...a.ol, fitil: C.WICKY, ziyaret: 1 } }, { ...b, st: 'flat' as const, ol: { ...b.ol, fitil: C.WICKY - 0.01, ziyaret: C.MANY } }]
    expect(kabulRetCumleGirdisi(C, zs).fitil).toEqual({ esik: 60, a: 1, b: 1, c: 0, d: 1 })
    const ayni = zs.map((z) => ({ ...z, ol: { ...z.ol, fitil: 0.5 } }))
    expect(kabulRetCumleGirdisi(C, ayni).ziyaret).toEqual({ many: C.MANY, a: 1, b: 1, c: 0, d: 1 })
  })

  it('süre zili: uykuda (bölge var, açık yok) son kilitten 7 gün zil, 14 gün kapanış — `train:p17.sure.*`', () => {
    const t = ac({ id: 'a', c: cizim('S', 1.2) })
    const dv = { ...t.durumVerisi, bolgeler: t.durumVerisi.bolgeler.map((z) => ({ ...z, st: 'held' as const })) }
    expect(EK.sureTavani!(S, t.durumVerisi, L + 8 * 864e5)).toBeNull() // açık bölge var
    expect(EK.sureTavani!(S, dv, L + 8 * 864e5)!.zil!.cumle.anahtar).toBe('train:p17.sure.hatirlat')
    expect(EK.sureTavani!(S, dv, L + 15 * 864e5)!.kapanis!.cumle.anahtar).toBe('train:p17.sure.kapandi')
    expect(kabulRetKalibi.uykuda!(S, dv)).toBe(true)
  })

  it('istemci turu açar: açık tur 3 bölgeden azsa ona eklenir (`eylem: karar`), değilse yeni tur; seri 1h NK + 4h NK4 okunur', async () => {
    const okunan: Array<[string, number]> = []
    const b = (turlar: Herhangi[]) => ({
      dersId: 'P17', seferId: 's1', sabitler: S, karar: { cizim: cizim('S', 1.2), okuma: 'RET' }, simdiMs: L, bakiyeP1x: 0, hedefTur: 1, bitenTur: 0, anahtar: 'k1',
      kapanmisMumlar: async (_s: string, iv: string, n: number) => (okunan.push([iv, n]), iv === '1h' ? M1H : M4H), turlar: async () => turlar,
    }) as unknown as IstemciTurBaglami
    const e1 = await EK.istemciTurAc!(b([]))
    expect([e1.eylem, okunan]).toEqual(['ac', [['1h', 119], ['4h', 89]]])
    const t = ac({ id: 'a', c: cizim('S', 0.8) })
    const e2 = await EK.istemciTurAc!(b([{ id: 't1', durum: 'ACIK', durumVerisi: t.durumVerisi }]))
    expect([e2.eylem, (e2 as Herhangi).turId]).toEqual(['karar', 't1'])
    const dolu = ac({ id: 'a', c: cizim('S', 1.2) }, { id: 'b', c: cizim('S', 0.8) }, { id: 'c', c: cizim('S', 0.5) })
    await expect(EK.istemciTurAc!(b([{ id: 't1', durum: 'ACIK', durumVerisi: dolu.durumVerisi }]))).rejects.toMatchObject({ kod: 'INVALID_DECISION', ayrinti: { neden: 'TUR_DOLU' } })
  })

  it('işlem kaydı kancası ekte (motor her 1m mumda sorar)', () => {
    const t = ac({ id: Z0.id, c: { a: Z0.girdi.y0, b: Z0.girdi.y1, dokunus: false } })
    const g = Number((SEF.islemDakikalari[0] as string).split('-')[0])
    expect(EK.islemKaydiGerekir!(S, gor(t) as Herhangi, mum1m(g))).toBe(true)
    expect(EK.islemKaydiGerekir!(S, gor(t) as Herhangi, mum1m(SEF.aralik1m[0]))).toBe(false)
    expect(aggTradeOrnegi({ a: 1, T: g + 5, p: 1, q: 1 })).not.toBeNull()
  })
})

/**
 * TRAIN · KALIP `tasfiye` (P08 · T004) NÖBETİ — TS-2g (2026-10-02) + P08-perp (2026-10-03)
 * TRAIN-MIMARI-NOTU §3.6 · DERSLER KARAR 3 / 10 / 33 / 34 / 39 / 40 / 41 · LKQGRXRH · FNV27F6M · FK0Z4763.
 *
 *  V — vektörler (`tests/sk/train/vektorler/p08.json`, üretici `uretec/p08-vektor-uret.cjs`):
 *      gerçek Binance USDⓈ-M BTCUSDT verisi (mark 1m/1h, funding kaydı, karar anının ilk perp
 *      işlemi); beklenen = üreticinin kalıptan BAĞIMSIZ kâhini (pilot formülleri, MMR 0.004;
 *      pilot 0.005 ayrı alan). Dolum son işlem, tetik mark, funding gerçek, BITTI/IFLAS.
 *  S — sefer sonları: gerçek iflas zinciri (5 tasfiye → IFLAS) · BITTI (kaldıraç değişip kapanan).
 *  T — saat toplama: açık turda 1m mark → 1h = Binance mark 1h; toplanamayan saat ATR'yi DONDURUR.
 *  F — funding kuralı (FNV27F6M): yön, bakiye → teminat sırası, çizgi kayması, olay sırası.
 *  U — uç işleyicisi: katı gövde, OFFLINE (spot fiyat, mark yok, funding bekliyor), tek pozisyon,
 *      karar öncesi mumlar, mark aralığı ve canlı mark tasfiyesi (son işlem değil).
 *  K — kural sınırları + sabitlerin kaynak izi.
 */
import fs from 'fs'
import path from 'path'

import type { Mum } from '../../src/features/market/klines.service'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import {
  BellekTurMotoru,
  TrainHatasi,
  bitenDeneyimMi,
  type BellekTur,
  type CanliFiyat,
  type FundingOlayi,
} from '../../src/features/sk-train/kalip.arayuz'
import {
  P08_KURAL_IZLERI,
  P08_SABITLERI,
  canliAcilisMi,
  enUcuzAcmaP1x,
  ogrenildiMi,
  p08BaslangicP1x,
  p08Karar,
  p08TurAc,
  tasfiyeFiyati,
  tasfiyeFiyatiTeminatla,
  tasfiyeKalibi,
  type P08Durum,
} from '../../src/features/sk-train/kalip/tasfiye'
import { tasfiyeKarnesi } from '../../src/features/sk-train/kalip.kayit'
import { TasfiyeKarnesiSemasi, TasfiyeSonucSemasi, sozlesmeyle } from '../../src/features/sk-train/train.schema'

const KOK = path.join(__dirname, '../..')
type Satir = [number, number, number, number, number, number]
interface Karar { ms: number; islem: 'kapat' | 'kaldirac'; kaldirac?: number }
interface Girdi { ad: string; yon: 'long' | 'short'; kaldirac: number; teminat: number; bakiyeP1x: number; girisMs: number; kararlar: Karar[] }
interface FundingKaydi { kayitMs: number; anMs: number; oran: number; markPrice: number; sonrakiAnMs: number }
interface Beklenen {
  kapanis: 'tasfiye' | 'oyuncu'
  kapatan: 'SUNUCU' | 'OYUNCU'
  cikis: number
  cikisMs: number
  cikisKaynak: string
  tasfiyeFiyati: number
  kaldirac: number
  teminat: number
  acilisUcretiP1x: number
  cikisUcretiP1x: number
  brutP1x: number
  netP1x: number
  kalanBakimP1x: number
  geriOdemeP1x: number
  kalanBakiyeP1x: number
  funding: { netP1x: number; teminattanP1x: number; satirlar: Array<Record<string, unknown>> }
  basaBas: { fiyat: number; yuzde: number; atr: number }
  atr: { acilis: number; son: number; kesik: boolean }
  acilisMesafesi: { abs: number; pct: number; atr: number }
  enYakinAtr: number
  uyarildi: boolean
  erken: boolean
  kaldiracDegisimi: { onceki: number; sonraki: number; istenen: number; kisildi: boolean; teminatSonra: number; tasfiyeSonra: number } | null
  seferSonu: 'IFLAS' | 'BITTI' | null
  sureMs: number
  pilotMmr: { mmr: number; tasfiyeFiyatiAcilis: number }
}
interface Vektor { ad: string; girdi: Girdi; beklenen: Beklenen }
const V = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p08.json'), 'utf8')) as {
  sabitler: { FEE: number; MMR: number; pilotMmr: number; BAL0: number }
  kaynak: { uclar: string[] }
  markMumlari1h: Satir[]
  markMumlari1m: Satir[]
  funding: FundingKaydi[]
  islemler: Record<string, { a: number; p: number; T: number }>
  vektorler: Vektor[]
  iflasSeferi: { baslangicP1x: number; turlar: Vektor[]; beklenenBakiyeP1x: number }
}
const DK = 60_000
const SAAT = 3_600_000
const mum = (r: Satir): Mum => ({ openTime: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: 0, closeTime: r[5] })
const H1 = V.markMumlari1h.map(mum)
const M1 = new Map(V.markMumlari1m.map((r) => [r[0], mum(r)]))
const dk = (ms: number) => {
  const m = M1.get(ms)
  if (!m) throw new Error(`vektörde mark mumu yok: ${ms}`)
  return m
}
const vektor = (ad: string) => {
  const v = [...V.vektorler, ...V.iflasSeferi.turlar].find((x) => x.ad === ad)
  if (!v) throw new Error(`vektör yok: ${ad}`)
  return v
}
/** Funding olayı (üretimdeki `perp.kaynak.ts › fundingOlayi` ile aynı biçim; burada bağımsız kurulur). */
const olay = (f: FundingKaydi): FundingOlayi => ({
  openTime: f.anMs - 1, closeTime: f.anMs - 1, open: f.markPrice, high: f.markPrice, low: f.markPrice, close: f.markPrice, volume: 0,
  olay: 'funding', anMs: f.anMs, kayitMs: f.kayitMs, oran: f.oran, markPrice: f.markPrice, sonrakiFundingMs: f.sonrakiAnMs, kaynak: `funding:${f.kayitMs}`,
})
/** Girişten sonra [basMs, sonAcilisMs] açılışlı mark mumları + aradaki funding olayları (girişten sonraki anlar), zaman sırasında. */
function girdiler(girisT: number, basMs: number, sonAcilisMs: number): Mum[] {
  const out: Mum[] = []
  for (let t = basMs; t <= sonAcilisMs; t += DK) out.push(dk(t))
  for (const f of V.funding) if (f.anMs > girisT && f.anMs - 1 >= basMs && f.anMs - 1 <= sonAcilisMs) out.push(olay(f))
  return out.sort((a, b) => a.openTime - b.openTime)
}
/** `ms` anında borsanın ilan ettiği sıradaki funding anı (geçmişte = sonraki kayıt). */
const sonrakiFunding = (ms: number) => V.funding.find((f) => f.anMs > ms)?.anMs ?? V.funding[V.funding.length - 1]!.sonrakiAnMs

/** Karar anı (dakika başı M0): canlı = M0'ın ilk perp işlemi + mark (M0 açılışı); aralık = işlenmemiş kapanmış dakika (M0 − 1 dk). */
function canliAn(M0: number, o: { aralik?: boolean } = {}): CanliFiyat {
  const tr = V.islemler[String(M0)]
  if (!tr) throw new Error(`vektörde işlem yok: ${M0}`)
  const ar = dk(M0 - DK)
  return {
    sembol: 'BTCUSDT', fiyat: tr.p, zamanMs: tr.T, kaynak: `perp-son-islem:${tr.a}`,
    mark: {
      fiyat: dk(M0).open, zamanMs: M0, sonrakiFundingMs: sonrakiFunding(tr.T),
      ...(o.aralik ? { aralik: { basMs: M0 - DK, high: ar.high, low: ar.low, mumlar: [M0 - DK] } } : {}),
    },
  }
}
/** Giriş anının saatlik bağlamı: kapanmış son 59 mark 1h + oluşan saatin o anki hâli (dakika toplamı + o anın markı). */
function saatlikMumlar(g: Girdi, kararMs: number, olusanla = true): Mum[] {
  const kapanmis = H1.filter((m) => m.closeTime < kararMs).slice(-59)
  expect(kapanmis).toHaveLength(59)
  const hs = Math.floor(g.girisMs / SAAT) * SAAT
  const markAc = dk(g.girisMs).open
  const once: Mum[] = []
  for (let t = hs; t < g.girisMs; t += DK) once.push(dk(t))
  const olusan: Mum = {
    openTime: hs, open: once.length ? once[0]!.open : markAc, high: Math.max(markAc, ...once.map((x) => x.high)),
    low: Math.min(markAc, ...once.map((x) => x.low)), close: markAc, volume: 0, closeTime: hs + SAAT - 1,
  }
  return olusanla ? [...kapanmis, olusan] : kapanmis
}

let simdi = 0
const yeniMotor = () => new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [tasfiyeKalibi] })
const seferAc = (m: BellekTurMotoru, baslangicP1x: number) =>
  m.seferAc({ userId: 'u1', dersId: 'P08', icerikSurumu: 1, baslangicP1x, hedefTur: null, sabitler: P08_SABITLERI })

function ac(m: BellekTurMotoru, seferId: string, g: Girdi, idemKey = `${g.ad}:ac`, olusanla = true): BellekTur {
  const c = canliAn(g.girisMs)
  simdi = c.zamanMs + 1_000
  return p08TurAc(m, {
    seferId, govde: { kalip: 'tasfiye', karar: { yon: g.yon, kaldirac: g.kaldirac, teminat: g.teminat } },
    canli: c, saatlikMumlar: saatlikMumlar(g, simdi, olusanla), simdiMs: simdi, idemKey,
  })
}

/** Vektörü uçtan uca koş: aç → kararlar (karar öncesi mumlar + aralık + canlı mark) → sunucu (mark mumları + funding). */
function kos(v: Vektor, m = yeniMotor(), seferId?: string, parcali = false): BellekTur {
  const g = v.girdi
  const sefer = seferId ? m.seferler.get(seferId)! : seferAc(m, g.bakiyeP1x)
  const tur = ac(m, sefer.id, g)
  expect(tur.durum).toBe('ACIK')
  const T0 = tur.dolumlar[0]!.zamanMs
  for (const k of g.kararlar) {
    const c = canliAn(k.ms, { aralik: true })
    simdi = c.zamanMs + 1_000
    const t = p08Karar(m, {
      turId: tur.id, govde: { karar: k.islem === 'kapat' ? { islem: 'kapat' } : { islem: 'kaldirac', kaldirac: k.kaldirac } },
      canli: c, dakikaMumlari: girdiler(T0, g.girisMs, k.ms - 2 * DK),
    })
    if (t.durum === 'KAPANDI') return t
  }
  const son = Math.floor(v.beklenen.cikisMs / DK) * DK
  const liste = girdiler(T0, g.girisMs, son)
  if (parcali) {
    for (const x of liste) {
      simdi = Math.max(x.closeTime + 5_001, simdi)
      m.mumlariIsle(tur.id, [x])
    }
  } else {
    simdi = son + DK + 5_000
    m.mumlariIsle(tur.id, liste)
  }
  return tur
}

const sonucu = (t: BellekTur) => t.sonuc as Record<string, any>

// ─── V · vektörler ──────────────────────────────────────────────────────────

describe('V · P08 vektörleri — gerçek USDⓈ-M perp verisi, bağımsız kâhin', () => {
  it('vektör seti: perp + mark + funding + BITTI sınırları; sabitler = ürün (MMR 0.004), pilot ayrı alan', () => {
    const ad = V.vektorler.map((v) => v.ad)
    for (const parca of ['tasfiye', 'kapat-kar', 'kapat-zarar', 'kaldirac', 'cizgisiz', 'kil-payi', 'kisilan', 'funding', 'iki-funding', 'teminattan']) {
      expect({ parca, var: ad.some((a) => a.includes(parca)) }).toEqual({ parca, var: true })
    }
    expect(V.sabitler.MMR).toBe(P08_SABITLERI.MMR!.deger)
    expect(V.sabitler.MMR).toBe(0.004) // KARAR 40 · MJDHV22M DOGRULANDI
    expect(V.sabitler.pilotMmr).toBe(0.005) // pilot değeri ayrı alan (KARAR 34 emsali)
    expect(V.sabitler.FEE).toBe(P08_SABITLERI.FEE!.deger)
    for (const u of V.kaynak.uclar) expect(u).toMatch(/^https:\/\/fapi\.binance\.com\/fapi\/v1\/(markPriceKlines|fundingRate|premiumIndex|klines|aggTrades)\?/)
    // funding anını geçen ≥ 5 gerçek vektör; biri teminattan; ikisi BITTI
    expect(V.vektorler.filter((v) => v.beklenen.funding.satirlar.length > 0).length).toBeGreaterThanOrEqual(5)
    expect(V.vektorler.some((v) => v.beklenen.funding.teminattanP1x > 0)).toBe(true)
    expect(V.vektorler.filter((v) => v.beklenen.seferSonu === 'BITTI').length).toBeGreaterThanOrEqual(2)
  })

  for (const v of V.vektorler) {
    it(`${v.ad}`, () => {
      const m = yeniMotor()
      const tur = kos(v, m)
      const b = v.beklenen
      const s = sonucu(tur)
      const d = tur.durumVerisi as P08Durum
      expect(tur.durum).toBe('KAPANDI')
      expect([s.kapanis, tur.kapatan]).toEqual([b.kapanis, b.kapatan])
      expect(s.piyasa).toBe('usdm-perp')
      // çizgi, kaldıraç, teminat (pilot `liqOf` / `changeLev`; funding teminattan düştüyse açık formül)
      expect(s.tasfiyeFiyati).toBeCloseTo(b.tasfiyeFiyati, 8)
      expect(s.kaldirac).toBe(b.kaldirac)
      expect(d.teminat).toBeCloseTo(b.teminat, 9)
      // dolumlar: giriş perp son işlem, çıkış (son işlem | tam çizgi); her biri %0,1 (KARAR 3)
      expect(tur.dolumlar).toHaveLength(2)
      const [giris, cikis] = tur.dolumlar
      const tr = V.islemler[String(v.girdi.girisMs)]!
      expect([giris!.fiyat, giris!.zamanMs, giris!.kaynak]).toEqual([tr.p, tr.T, `perp-son-islem:${tr.a}`])
      expect(giris!.adet).toBeCloseTo((v.girdi.teminat * v.girdi.kaldirac) / tr.p, 12)
      expect(giris!.yon).toBe(v.girdi.yon === 'long' ? 'BUY' : 'SELL')
      expect(giris!.ucretP1x).toBe(b.acilisUcretiP1x)
      expect(cikis!.fiyat).toBeCloseTo(b.cikis, 8)
      expect([cikis!.zamanMs, cikis!.kaynak, cikis!.ucretP1x]).toEqual([b.cikisMs, b.cikisKaynak, b.cikisUcretiP1x])
      expect(cikis!.yon).toBe(v.girdi.yon === 'long' ? 'SELL' : 'BUY')
      expect(tur.ucretP1x).toBe(b.acilisUcretiP1x + b.cikisUcretiP1x) // funding ücret değil
      // döküm: brüt − ücretler ± funding = net; tasfiyede −teminat − açılış ücreti ± funding
      expect([s.brutP1x, s.cikisUcretiP1x, s.kalanBakimP1x, s.geriOdemeP1x]).toEqual([b.brutP1x, b.cikisUcretiP1x, b.kalanBakimP1x, b.geriOdemeP1x])
      expect(tur.netP1x).toBe(b.netP1x)
      if (b.kapanis === 'tasfiye') {
        expect(tur.netP1x).toBe(-s.teminatP1x - s.acilisUcretiP1x + s.funding.netP1x)
        expect(-s.brutP1x + s.cikisUcretiP1x + s.kalanBakimP1x).toBe(s.teminatP1x)
      } else {
        expect(tur.netP1x).toBe(s.brutP1x - s.acilisUcretiP1x - s.cikisUcretiP1x + s.funding.netP1x)
      }
      // funding defteri (KARAR 41): ayrı satırlar, gerçek kayıt
      expect(s.funding).toEqual(b.funding)
      expect(m.seferler.get(tur.seferId)!.bakiyeP1x).toBe(b.kalanBakiyeP1x)
      // başa baş + ATR (mark 1h, Wilder) + mark mesafesi + uyarı izi
      expect(s.basaBas.fiyat).toBeCloseTo(b.basaBas.fiyat, 8)
      expect(s.basaBas.yuzde).toBeCloseTo(b.basaBas.yuzde, 12)
      expect(s.basaBas.atr).toBeCloseTo(b.basaBas.atr, 9)
      expect(s.atr.acilis).toBeCloseTo(b.atr.acilis, 9)
      expect(s.atr.son).toBeCloseTo(b.atr.son, 9)
      expect(s.atr.kesik).toBe(b.atr.kesik)
      expect(s.acilisMesafesi.abs).toBeCloseTo(b.acilisMesafesi.abs, 8)
      expect(s.acilisMesafesi.pct).toBeCloseTo(b.acilisMesafesi.pct, 12)
      expect(s.acilisMesafesi.atr).toBeCloseTo(b.acilisMesafesi.atr, 9)
      expect(s.enYakinAtr).toBeCloseTo(b.enYakinAtr, 9)
      expect([s.uyarildi, s.erken]).toEqual([b.uyarildi, b.erken])
      // kaldıraç değişimi (pilot `changeLev`)
      if (b.kaldiracDegisimi) {
        expect(s.kaldiracDegisti).toBe(true)
        const k = d.kaldiracDegisimleri[0]!
        expect([k.onceki, k.sonraki, k.istenen, k.kisildi]).toEqual([b.kaldiracDegisimi.onceki, b.kaldiracDegisimi.sonraki, b.kaldiracDegisimi.istenen, b.kaldiracDegisimi.kisildi])
        expect(k.teminatSonra).toBeCloseTo(b.kaldiracDegisimi.teminatSonra, 9)
        expect(k.tasfiyeSonra).toBeCloseTo(b.kaldiracDegisimi.tasfiyeSonra, 8)
      } else {
        expect(s.kaldiracDegisti).toBe(false)
      }
      // sefer sonu (KARAR 39): IFLAS önce; BITTI = canlı açılış ∧ kaldıraç değişti ∧ kapandı
      expect(s.seferSonu).toBe(b.seferSonu)
      expect(m.seferler.get(tur.seferId)!.durum).toBe(b.seferSonu ?? 'ACIK')
      expect(s.sureMs).toBe(b.sureMs)
      expect(s.kaynakIzleri).toEqual(P08_KURAL_IZLERI)
      expect(bitenDeneyimMi(tur)).toBe(true)
      // pilot MMR (0.005) ayrı alan: çizgi ürünle farklı (denetim izi)
      expect(tasfiyeFiyati(v.girdi.yon, tr.p, v.girdi.kaldirac, b.pilotMmr.mmr)).toBeCloseTo(b.pilotMmr.tasfiyeFiyatiAcilis, 8)
      if (v.girdi.kaldirac > 1) expect(b.pilotMmr.tasfiyeFiyatiAcilis).not.toBeCloseTo(tasfiyeFiyati(v.girdi.yon, tr.p, v.girdi.kaldirac, 0.004), 2)
    })
  }

  it('sınır durumları vektörde: çizgisiz 1× (çizgi 0), kıl payı (değmeden < 1 ATR → ERKEN), kısılan kaldıraç, funding teminattan', () => {
    const v = (p: string) => V.vektorler.find((x) => x.ad.includes(p))!
    expect(v('cizgisiz').beklenen.tasfiyeFiyati).toBe(0)
    const kil = v('kil-payi').beklenen
    expect([kil.kapanis, kil.uyarildi, kil.erken]).toEqual(['oyuncu', true, true])
    expect(kil.enYakinAtr).toBeGreaterThan(0)
    expect(kil.enYakinAtr).toBeLessThan(1)
    const k = v('kisilan').beklenen.kaldiracDegisimi!
    expect(k.kisildi).toBe(true)
    expect(k.sonraki).toBeGreaterThan(k.istenen)
    const t = v('teminattan').beklenen
    expect(t.funding.teminattanP1x).toBeGreaterThan(0)
    expect(t.teminat).toBeLessThan(v('teminattan').girdi.teminat)
  })
})

// ─── S · sefer sonları ──────────────────────────────────────────────────────

// ─── Z · sonuç + karne sözleşmesi (P08 KUYRUK #4) ───────────────────────────

describe('Z · P08 `sonuc` / `karne` Zod sözleşmesi — gerçek kalıp çıktısı', () => {
  const ALANLAR = Object.keys(TasfiyeSonucSemasi.shape).sort()
  const karneOf = (m: BellekTurMotoru, seferId: string, baslangicP1x: number) =>
    tasfiyeKarnesi({ baslangicP1x, turlar: [...m.turlar.values()].filter((t) => t.seferId === seferId) as never })

  it('her vektörün kapanışı şemaya uyar, alan kümesi birebir (fazla/eksik yok); kapanış, yön ve sefer sonu dalları kapsanır', () => {
    const goruldu = new Set<string>()
    for (const v of [...V.vektorler, ...V.iflasSeferi.turlar]) {
      const s = sonucu(kos(v))
      expect(TasfiyeSonucSemasi.safeParse(s).success).toBe(true)
      expect(Object.keys(s).sort()).toEqual(ALANLAR)
      goruldu.add(`kapanis:${s.kapanis}`).add(`yon:${s.yon}`).add(`sefer:${s.seferSonu}`).add(`funding:${s.funding.satirlar.length > 0}`)
    }
    for (const d of ['kapanis:tasfiye', 'kapanis:oyuncu', 'yon:long', 'yon:short', 'sefer:BITTI', 'sefer:null', 'funding:true', 'funding:false']) expect(goruldu).toContain(d)
  })

  it('karne: iflas zinciri — her pozisyondan sonra (açık sefer: cümle yok) ve IFLAS sonunda (cümle var) şemaya uyar; `son` = son kapanış', () => {
    const m = yeniMotor()
    const b = p08BaslangicP1x(P08_SABITLERI)
    const sefer = seferAc(m, b)
    expect(karneOf(m, sefer.id, b)).toBeNull()
    V.iflasSeferi.turlar.forEach((v, i) => {
      const tur = kos(v, m, sefer.id)
      const k = karneOf(m, sefer.id, b) as Record<string, any>
      expect(TasfiyeKarnesiSemasi.safeParse(k).success).toBe(true)
      expect([k.pozisyon, k.son]).toEqual([i + 1, tur.sonuc])
      expect(k.seferSonu).toBe(i < V.iflasSeferi.turlar.length - 1 ? null : 'IFLAS')
    })
    // açık pozisyon varken cümle null (sefer sürüyor)
    const m2 = yeniMotor()
    const s2 = seferAc(m2, b)
    kos(V.iflasSeferi.turlar[0]!, m2, s2.id)
    ac(m2, s2.id, V.iflasSeferi.turlar[1]!.girdi)
    const acik = karneOf(m2, s2.id, b) as Record<string, any>
    expect([TasfiyeKarnesiSemasi.safeParse(acik).success, acik.cumle]).toEqual([true, null])
    expect(Array.isArray((karneOf(m, sefer.id, b) as Record<string, any>).cumle)).toBe(true)
  })

  it('ham değer değişmez: `sozlesmeyle` verilen nesneyi AYNEN döndürür (Zod çıktısı değil — anahtar sırası korunur)', () => {
    const s = sonucu(kos(V.vektorler[0]!))
    const ters = Object.fromEntries(Object.entries(s).reverse())
    const r = sozlesmeyle(TasfiyeSonucSemasi, ters)
    expect(r).toBe(ters)
    expect(JSON.stringify(r)).toBe(JSON.stringify(ters))
    expect(JSON.stringify(TasfiyeSonucSemasi.parse(ters))).not.toBe(JSON.stringify(ters)) // Zod çıktısı sırayı şemaya çevirirdi
  })

  it('sözleşme kayması sessiz geçmez: fazla / eksik alan, yanlış tür, bilinmeyen kapanış ya da kural izi → hata', () => {
    const s = sonucu(kos(V.vektorler[0]!))
    const bozuk: Array<Record<string, unknown>> = [
      { ...s, fazla: 1 },
      Object.fromEntries(Object.entries(s).filter(([k]) => k !== 'brutP1x')),
      { ...s, netP1x: String(s.netP1x) },
      { ...s, netP1x: s.netP1x + 0.5 },
      { ...s, kapanis: 'borsa' },
      { ...s, piyasa: 'spot' },
      { ...s, seferSonu: 'VOID' },
      { ...s, kaynakIzleri: { ...s.kaynakIzleri, yeni: 'ABCDEFGH' } },
      { ...s, funding: { ...s.funding, satirlar: [{}] } },
      { ...s, atr: { ...s.atr, tanim: 'sma' } },
    ]
    for (const x of bozuk) expect(() => sozlesmeyle(TasfiyeSonucSemasi, x)).toThrow()
    const k = { pozisyon: 1, netP1x: s.netP1x, bakiyeP1x: 100_000 + s.netP1x, seferSonu: null, ogrenildi: false, erken: false, son: s, cumle: null, puan: null }
    expect(TasfiyeKarnesiSemasi.safeParse(k).success).toBe(true)
    for (const x of [{ ...k, puan: 0 }, { ...k, pozisyon: 0 }, { ...k, son: { ...s, fazla: 1 } }, { ...k, ek: true }]) expect(TasfiyeKarnesiSemasi.safeParse(x).success).toBe(false)
  })

  it('bağ: kalıp kapanışı ve karne üretimi şemadan geçer — bozuk iç durum kapanışta, bozuk sonuç karnede hata verir (sessiz yazılmaz)', () => {
    const v = V.vektorler.find((x) => x.girdi.kararlar.some((k) => k.islem === 'kapat'))!
    const m = yeniMotor()
    const sefer = seferAc(m, v.girdi.bakiyeP1x)
    const tur = ac(m, sefer.id, v.girdi)
    ;(tur.durumVerisi as P08Durum).acilisKaynagi = '' // sözleşme: kaynak boş olamaz
    const k = v.girdi.kararlar.find((x) => x.islem === 'kapat')!
    const c = canliAn(k.ms, { aralik: true })
    simdi = c.zamanMs + 1_000
    expect(() => p08Karar(m, { turId: tur.id, govde: { karar: { islem: 'kapat' } }, canli: c, dakikaMumlari: girdiler(tur.dolumlar[0]!.zamanMs, v.girdi.girisMs, k.ms - 2 * DK) })).toThrow()
    const iyi = kos(v)
    const karne = (sonuc: unknown) => () => tasfiyeKarnesi({ baslangicP1x: 100_000, turlar: [{ ...iyi, sonuc }] as never })
    expect(karne(iyi.sonuc)).not.toThrow()
    expect(karne({ ...(iyi.sonuc as object), fazla: 1 })).toThrow()
  })
})

describe('S · sefer sonları: gerçek iflas zinciri · BITTI', () => {
  it('BAL0 1000 → ardışık gerçek 50× tasfiyeler → IFLAS (bakiye < en ucuz açılış); sonra yeni tur CAMPAIGN_CLOSED', () => {
    const m = yeniMotor()
    const sefer = seferAc(m, p08BaslangicP1x(P08_SABITLERI))
    expect(sefer.bakiyeP1x).toBe(V.iflasSeferi.baslangicP1x)
    let beklenen = sefer.bakiyeP1x
    V.iflasSeferi.turlar.forEach((v, i) => {
      expect(v.girdi.bakiyeP1x).toBe(beklenen)
      if (i > 0) expect(v.girdi.girisMs).toBeGreaterThan(V.iflasSeferi.turlar[i - 1]!.beklenen.cikisMs) // gerçek zaman sırası
      const tur = kos(v, m, sefer.id)
      expect([tur.durum, sonucu(tur).kapanis]).toEqual(['KAPANDI', 'tasfiye'])
      expect(tur.netP1x).toBe(v.beklenen.netP1x)
      beklenen += tur.netP1x!
      expect(sefer.bakiyeP1x).toBe(beklenen)
      expect(sefer.durum).toBe(i < V.iflasSeferi.turlar.length - 1 ? 'ACIK' : 'IFLAS')
    })
    expect(sefer.bakiyeP1x).toBe(V.iflasSeferi.beklenenBakiyeP1x)
    expect(sefer.bakiyeP1x).toBeLessThan(enUcuzAcmaP1x(P08_SABITLERI))
    expect(enUcuzAcmaP1x(P08_SABITLERI)).toBe(5_005)
    expect(() => ac(m, sefer.id, { ...V.vektorler[0]!.girdi, kaldirac: 1, teminat: 50 }, 'iflas-sonrasi')).toThrow(expect.objectContaining({ kod: 'CAMPAIGN_CLOSED' }))
  })

  it('BITTI: canlı açılmış + açıkken kaldıracı değişmiş pozisyon kapanınca (oyuncu ya da tasfiye) sefer BITTI; sonra yeni tur yok', () => {
    for (const ad of ['long-10x-kaldirac-40x-tasfiye', 'long-50x-250-kisilan-kaldirac']) {
      const m = yeniMotor()
      const v = vektor(ad)
      const tur = kos(v, m)
      const sefer = m.seferler.get(tur.seferId)!
      expect([ad, sefer.durum, ogrenildiMi(tur.durumVerisi as P08Durum)]).toEqual([ad, 'BITTI', true])
      expect(() => ac(m, sefer.id, V.vektorler[0]!.girdi, 'bitti-sonrasi')).toThrow(expect.objectContaining({ kod: 'CAMPAIGN_CLOSED' }))
    }
  })

  it('BITTI değil: kaldıraç değişmeden kapanan pozisyon seferi açık bırakır; kaldıraç aynı değere "değişirse" iz yok', () => {
    const m = yeniMotor()
    const tur = kos(vektor('long-25x-250-kapat-kar'), m)
    expect(m.seferler.get(tur.seferId)!.durum).toBe('ACIK')
    expect(ogrenildiMi(tur.durumVerisi as P08Durum)).toBe(false)
    const d = tur.durumVerisi as P08Durum
    expect(ogrenildiMi({ ...d, kaldiracDegisimleri: [{ ...({} as P08Durum['kaldiracDegisimleri'][number]), onceki: 10, sonraki: 10 }] })).toBe(false)
    // canlı açılış izi: yalnız perp son işlem kimliği; mum/spot kaynaklı açılış BITTI saymaz
    expect(canliAcilisMi('perp-son-islem:3473920107')).toBe(true)
    for (const k of ['canli-1s', 'mark-1m:1', 'perp-son-islem:', 'gecmis-aggTrades:5']) expect([k, canliAcilisMi(k)]).toEqual([k, false])
    const kd = [{ ...({} as P08Durum['kaldiracDegisimleri'][number]), onceki: 10, sonraki: 40 }]
    expect(ogrenildiMi({ acilisKaynagi: 'canli-1s', kaldiracDegisimleri: kd })).toBe(false)
    expect(ogrenildiMi({ acilisKaynagi: 'perp-son-islem:7', kaldiracDegisimleri: kd })).toBe(true)
  })
})

// ─── T · saat toplama + ATR yenileme ────────────────────────────────────────

describe('T · açık turda 1m mark → 1h toplama = Binance mark 1h; ATR atr.ts', () => {
  const v = V.vektorler.filter((x) => x.beklenen.cikisMs - x.girdi.girisMs > 3 * SAAT)[0]!

  it('saat sınırları: toplanan saatler Binance mark 1h ile birebir (OHLC), ATR yenilenir', () => {
    const tur = kos(v)
    const d = tur.durumVerisi as P08Durum
    expect(d.yeniSaatler.length).toBeGreaterThanOrEqual(2)
    for (const s of d.yeniSaatler) {
      const b = H1.find((h) => h.openTime === s[0])!
      expect([s[1], s[2], s[3], s[4], s[5]]).toEqual([b.open, b.high, b.low, b.close, b.closeTime])
    }
    expect(d.atr).not.toBe(d.atrAcilis)
  })

  it('dakika dakika işlemek (worker) tek seferde işlemekle aynı sonucu verir', () => {
    for (const x of V.vektorler.filter((y) => y.girdi.kararlar.length === 0)) {
      const tek = kos(x)
      const parca = kos(x, yeniMotor(), undefined, true)
      expect(parca.sonuc).toEqual(tek.sonuc)
      expect(parca.dolumlar).toEqual(tek.dolumlar)
      expect(parca.netP1x).toBe(tek.netP1x)
    }
  })

  it('oluşan saatin açılış hâli yoksa o saat toplanamaz → ATR DONAR, `kesik` (uydurma mum yok); para aynı', () => {
    const x = vektor('long-50x-100-tasfiye')
    const m = yeniMotor()
    const sefer = seferAc(m, x.girdi.bakiyeP1x)
    const tur = ac(m, sefer.id, x.girdi, 'k', false)
    const son = Math.floor(x.beklenen.cikisMs / DK) * DK
    simdi = son + DK + 5_000
    m.mumlariIsle(tur.id, girdiler(tur.dolumlar[0]!.zamanMs, x.girdi.girisMs, son))
    const s = sonucu(tur)
    if (Math.floor(x.beklenen.cikisMs / SAAT) > Math.floor(x.girdi.girisMs / SAAT)) {
      expect(s.atr.kesik).toBe(true)
      expect(s.atr.son).toBe(s.atr.acilis)
    }
    expect(tur.netP1x).toBe(x.beklenen.netP1x)
  })
})

// ─── F · funding (KARAR 41 · FNV27F6M) ──────────────────────────────────────

describe('F · funding kuralı', () => {
  it('yön: oran > 0 LONG öder, SHORT alır (tutar = adet × kayıt markPrice × oran, cent); ödeme dolum değil, ücret yok', () => {
    for (const v of V.vektorler.filter((x) => x.beklenen.funding.satirlar.length > 0)) {
      const tur = kos(v)
      const d = tur.durumVerisi as P08Durum
      for (const f of d.fundingSatirlari) {
        const tutar = d.adet * f.markPrice * f.oran
        const beklenen = Math.sign(v.girdi.yon === 'long' ? -tutar : tutar) * Math.round(Math.abs(tutar) * 100)
        expect(f.tutarP1x).toBe(beklenen === 0 ? 0 : beklenen)
        expect(f.anMs % DK).toBe(0)
        expect(f.kayitMs - f.anMs).toBeLessThan(1_000) // kayıt nominal anın ms'leri içinde (ölçüm +0…+5)
        expect(f.anMs).toBeGreaterThan(d.acilisMs)
      }
      expect(tur.dolumlar.every((x) => !x.kaynak.startsWith('funding:'))).toBe(true)
    }
  })

  it('bakiye yetmezse kalan TEMİNATTAN düşer → çizgi açık formülle kayar; bakiye yetiyorsa çizgi yerinde', () => {
    const v = vektor('funding-teminattan-cizgi-kayar')
    const tur = kos(v)
    const d = tur.durumVerisi as P08Durum
    const f = d.fundingSatirlari[0]!
    expect(f.teminattanP1x).toBeGreaterThan(0)
    expect(f.teminattanP1x).toBeLessThan(-f.tutarP1x)
    // serbest bakiye ödeme öncesi = sefer bakiyesi − açılış ücreti − teminat (P1X)
    const serbest = v.girdi.bakiyeP1x - d.acilisUcretiP1x - Math.round(v.girdi.teminat * 100)
    expect(f.teminattanP1x).toBe(-f.tutarP1x - serbest)
    expect(d.teminat).toBeCloseTo(v.girdi.teminat - f.teminattanP1x / 100, 12)
    expect(d.tasfiye).toBe(tasfiyeFiyatiTeminatla(d.yon, d.giris, d.adet, d.teminat, 0.004))
    expect(d.tasfiye).not.toBe(tasfiyeFiyati(d.yon, d.giris, d.kaldirac, 0.004))
    // bakiyeden ödenen funding çizgiyi oynatmaz
    const b = vektor('long-1x-50-cizgisiz-funding')
    const t2 = kos(b).durumVerisi as P08Durum
    expect(t2.fundingTeminattanP1x).toBe(0)
    expect(t2.tasfiye).toBe(tasfiyeFiyati(t2.yon, t2.giris, t2.kaldirac, 0.004))
    // açık formül, teminat = N/L iken pilot formülüyle aynı çizgi
    expect(tasfiyeFiyatiTeminatla('long', 80_000, 0.0625, 100, 0.004)).toBeCloseTo(tasfiyeFiyati('long', 80_000, 50, 0.004), 6)
    expect(tasfiyeFiyatiTeminatla('short', 80_000, 0.0625, 100, 0.004)).toBeCloseTo(tasfiyeFiyati('short', 80_000, 50, 0.004), 6)
  })

  it('funding sonrası kaldıraç: kullanılabilir bakiye funding\'i sayar (bakiye − açılış ücreti ± funding − teminat); kısma ona göre', () => {
    const v = vektor('funding-teminattan-cizgi-kayar')
    const g = v.girdi
    const m = yeniMotor()
    const sefer = seferAc(m, g.bakiyeP1x)
    const tur = ac(m, sefer.id, g)
    const T0 = tur.dolumlar[0]!.zamanMs
    const k = g.kararlar[0]!
    const c = canliAn(k.ms, { aralik: true })
    simdi = c.zamanMs + 1_000
    const t = p08Karar(m, { turId: tur.id, govde: { karar: { islem: 'kaldirac', kaldirac: 1 } }, canli: c, dakikaMumlari: girdiler(T0, g.girisMs, k.ms - 2 * DK) })
    const d = t.durumVerisi as P08Durum
    expect(d.fundingSatirlari).toHaveLength(1)
    const once = d.kaldiracDegisimleri[0]!
    const serbest = (g.bakiyeP1x - d.acilisUcretiP1x + d.fundingNetP1x - Math.round(once.teminatOnce * 100)) / 100
    expect(serbest).toBeGreaterThanOrEqual(0)
    expect(once.kisildi).toBe(true)
    expect(once.sonraki).toBe(Math.ceil(d.buyukluk / (once.teminatOnce + serbest)))
    expect(once.sonraki).not.toBe(Math.ceil(d.buyukluk / (once.teminatOnce + serbest - d.fundingNetP1x / 100)))
  })

  it('kayan çizgi o anın markını geçerse borsa funding anında tasfiye eder (kural sınırı)', () => {
    const v = vektor('funding-teminattan-cizgi-kayar')
    const g = v.girdi
    const m = yeniMotor()
    const sefer = seferAc(m, g.bakiyeP1x)
    const tur = ac(m, sefer.id, g)
    const d0 = tur.durumVerisi as P08Durum
    const f = V.funding.find((x) => x.anMs === d0.sonrakiFundingMs)!
    // kural sınırı: o anın markı kayan çizginin hemen ötesinde (kayıt markPrice'ı)
    const kayan = tasfiyeFiyatiTeminatla(d0.yon, d0.giris, d0.adet, d0.teminat - 0.25, 0.004) // ≥ 25 P1X teminattan
    const sinir = { ...f, oran: (d0.yon === 'long' ? 1 : -1) * (0.0035 + 25 / 100 / (d0.adet * f.markPrice)), markPrice: d0.yon === 'long' ? kayan * 0.9999 : kayan * 1.0001 }
    simdi = f.anMs + 10_000
    m.mumlariIsle(tur.id, [...girdiler(d0.acilisMs, g.girisMs, f.anMs - 2 * DK), olay(sinir)])
    expect([tur.durum, sonucu(tur).kapanis, tur.dolumlar[1]!.kaynak, tur.dolumlar[1]!.zamanMs]).toEqual(['KAPANDI', 'tasfiye', `funding:${f.kayitMs}`, f.anMs])
    expect(tur.netP1x).toBe(-sonucu(tur).teminatP1x - d0.acilisUcretiP1x + sonucu(tur).funding.netP1x)
  })

  it('beklenmeyen funding anı (sıra dışı olay) kalıp kusurudur — sessiz geçilmez', () => {
    const v = vektor('long-1x-50-cizgisiz-funding')
    const m = yeniMotor()
    const sefer = seferAc(m, v.girdi.bakiyeP1x)
    const tur = ac(m, sefer.id, v.girdi)
    const d0 = tur.durumVerisi as P08Durum
    const f = V.funding.find((x) => x.anMs === d0.sonrakiFundingMs)!
    simdi = f.anMs + 8 * SAAT + 10_000
    expect(() => m.mumlariIsle(tur.id, [olay({ ...f, anMs: f.anMs + 8 * SAAT })])).toThrow(RangeError)
  })
})

// ─── U · uç işleyicisi ──────────────────────────────────────────────────────

describe('U · uç işleyicisi (gövde Zod) — bellek içi tur motoruna karşı', () => {
  const v = vektor('long-50x-100-tasfiye')
  const kur = () => {
    const m = yeniMotor()
    const sefer = seferAc(m, 100_000)
    const c0 = canliAn(v.girdi.girisMs)
    simdi = c0.zamanMs + 1_000
    const acil = (karar: unknown, o: { idemKey?: string; kalip?: string; canliFiyat?: CanliFiyat | null; saatlik?: Mum[] } = {}) =>
      p08TurAc(m, {
        seferId: sefer.id, govde: { kalip: o.kalip ?? 'tasfiye', karar },
        canli: o.canliFiyat === undefined ? c0 : o.canliFiyat,
        saatlikMumlar: o.saatlik ?? saatlikMumlar(v.girdi, simdi), simdiMs: simdi, idemKey: o.idemKey ?? 'u',
      })
    return { m, sefer, acil, c0 }
  }
  const GECERLI = { yon: 'long', kaldirac: 50, teminat: 100 }

  it('katı gövde: istemci `baglam` gönderemez; kaldıraç 1–50 tamsayı; teminat yalnız 50/100/250; yön; kalıp', () => {
    const { m, acil } = kur()
    const kotu: unknown[] = [
      { ...GECERLI, baglam: { bakiyeP1x: 99_999_999, atrMumlari: [], saatMumu: null } },
      { ...GECERLI, kaldirac: 51 }, { ...GECERLI, kaldirac: 0 }, { ...GECERLI, kaldirac: 2.5 },
      { ...GECERLI, teminat: 75 }, { ...GECERLI, yon: 'up' }, { yon: 'long', kaldirac: 50 },
    ]
    kotu.forEach((k, i) => expect(() => acil(k, { idemKey: `k${i}` })).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' })))
    expect(() => acil(GECERLI, { kalip: 'tp-sl-tur' })).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    expect(m.turlar.size).toBe(0)
  })

  it('MARKET_OFFLINE: canlı yok/bayat · SPOT fiyat (perp son işlem değil) · mark yok · ATR için kapanmış saat yetmez/delikli', () => {
    const { m, acil, c0 } = kur()
    expect(() => acil(GECERLI, { canliFiyat: null })).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE' }))
    expect(() => acil(GECERLI, { canliFiyat: { ...c0, zamanMs: simdi - TAZE_MS - 1 } })).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE' }))
    const { kaynak: _k, mark: _m, ...spot } = c0
    expect(() => acil(GECERLI, { canliFiyat: spot })).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE' }))
    expect(() => acil(GECERLI, { canliFiyat: { ...c0, kaynak: 'canli-1s' } })).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE' }))
    expect(() => acil(GECERLI, { canliFiyat: { ...c0, mark: undefined } })).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE' }))
    expect(() => acil(GECERLI, { saatlik: saatlikMumlar(v.girdi, simdi).slice(-15) })).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE' }))
    const delikli = saatlikMumlar(v.girdi, simdi)
    delikli.splice(30, 1)
    expect(() => acil(GECERLI, { saatlik: delikli })).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE' }))
    expect(m.turlar.size).toBe(0)
    expect(acil(GECERLI, { saatlik: saatlikMumlar(v.girdi, simdi).slice(-16) }).durum).toBe('ACIK')
  })

  it('açılış: mark çizginin ötesindeyse RED (açılır açılmaz tasfiye olurdu); mesafe mark\'tan', () => {
    const { acil, c0 } = kur()
    const liq = tasfiyeFiyati('long', c0.fiyat, 50, 0.004)
    expect(() => acil(GECERLI, { canliFiyat: { ...c0, mark: { ...c0.mark!, fiyat: liq } }, idemKey: 'r' })).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    const t = acil(GECERLI, { idemKey: 'ok' })
    const d = t.durumVerisi as P08Durum
    expect(d.acilisMesafesi.abs).toBeCloseTo(c0.mark!.fiyat - d.tasfiye, 9)
    expect(d.markAcilis).toBe(c0.mark!.fiyat)
    expect(d.sonrakiFundingMs).toBe(c0.mark!.sonrakiFundingMs)
  })

  it('tek pozisyon: açıkken ikincisi açılmaz; aynı idemKey ilk turu döner (yan etki yok)', () => {
    const { m, acil } = kur()
    const t1 = acil(GECERLI, { idemKey: 'bir' })
    expect(acil({ yon: 'short', kaldirac: 5, teminat: 50 }, { idemKey: 'bir' })).toBe(t1)
    expect(() => acil({ yon: 'short', kaldirac: 5, teminat: 50 }, { idemKey: 'iki' })).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION', ayrinti: { acikTurId: t1.id } }))
    expect(m.turlar.size).toBe(1)
  })

  const tasfiyeDakikasi = () => Math.floor(v.beklenen.cikisMs / DK) * DK

  it('oyuncu yokken mark çizgiye değdiyse karar gelmez: önce mumlar işlenir → sunucu tasfiyesi, sonra ROUND_CLOSED', () => {
    const { m, acil } = kur()
    const tur = acil(GECERLI)
    const son = tasfiyeDakikasi()
    const M0 = son + 2 * DK
    // M0'ın gerçek işlemi vektörde yok → canlı fiyat vektördeki ilk işlemle (karar zaten mumla kapanır)
    const c = { ...canliAn(v.girdi.girisMs), zamanMs: M0, mark: { fiyat: dk(M0).open, zamanMs: M0, sonrakiFundingMs: sonrakiFunding(M0) } }
    simdi = M0 + 1_000
    expect(() => p08Karar(m, { turId: tur.id, govde: { karar: { islem: 'kapat' } }, canli: c, dakikaMumlari: girdiler(tur.dolumlar[0]!.zamanMs, v.girdi.girisMs, son) }))
      .toThrow(expect.objectContaining({ kod: 'ROUND_CLOSED' }))
    expect([tur.durum, tur.kapatan, sonucu(tur).kapanis, tur.netP1x]).toEqual(['KAPANDI', 'SUNUCU', 'tasfiye', v.beklenen.netP1x])
  })

  it('işlenmemiş dakikanın MARK aralığı çizgiye değdiyse karar anında borsa kapatır (kaynak mark-1m, tam çizgide)', () => {
    const { m, acil, c0 } = kur()
    const tur = acil(GECERLI)
    const son = tasfiyeDakikasi()
    const M0 = son + DK // aralık = tasfiye dakikası (henüz işlenmedi)
    const ar = dk(son)
    const c = { ...c0, zamanMs: M0 + 10, mark: { fiyat: dk(M0).open, zamanMs: M0, sonrakiFundingMs: sonrakiFunding(M0), aralik: { basMs: son, high: ar.high, low: ar.low, mumlar: [son] } } }
    simdi = M0 + 1_000
    const t = p08Karar(m, { turId: tur.id, govde: { karar: { islem: 'kapat' } }, canli: c, dakikaMumlari: girdiler(tur.dolumlar[0]!.zamanMs, v.girdi.girisMs, son - DK) })
    expect([t.durum, t.kapatan, sonucu(t).kapanis]).toEqual(['KAPANDI', 'OYUNCU', 'tasfiye'])
    expect(t.dolumlar[1]!.kaynak).toBe(`mark-1m:${son}`)
    expect(t.dolumlar[1]!.fiyat).toBe((t.durumVerisi as P08Durum).tasfiye)
    expect(t.netP1x).toBe(v.beklenen.netP1x)
  })

  it('tetik MARK\'tır, son işlem değil: son işlem çizginin ötesinde ama mark değil → tasfiye YOK, oyuncu son işlemden kapatır; mark ötede → tasfiye (mark-canli)', () => {
    const { m, acil, c0 } = kur()
    const tur = acil(GECERLI)
    const d = tur.durumVerisi as P08Durum
    simdi = c0.zamanMs + 20_000
    const kural = { ...c0, zamanMs: simdi - 1_000, fiyat: d.tasfiye - 5, mark: { ...c0.mark!, zamanMs: simdi - 1_000, fiyat: d.tasfiye + 5 } } // kural sınırı
    const t = p08Karar(m, { turId: tur.id, govde: { karar: { islem: 'kapat' } }, canli: kural, dakikaMumlari: [] })
    expect([sonucu(t).kapanis, t.dolumlar[1]!.fiyat, t.dolumlar[1]!.kaynak]).toEqual(['oyuncu', d.tasfiye - 5, c0.kaynak])
    const k2 = kur()
    const t2 = k2.acil(GECERLI)
    const d2 = t2.durumVerisi as P08Durum
    simdi = c0.zamanMs + 20_000
    const s2 = p08Karar(k2.m, { turId: t2.id, govde: { karar: { islem: 'kapat' } }, canli: { ...kural, fiyat: d2.tasfiye + 5, mark: { ...kural.mark, fiyat: d2.tasfiye } }, dakikaMumlari: [] })
    expect([sonucu(s2).kapanis, s2.dolumlar[1]!.fiyat, s2.dolumlar[1]!.kaynak]).toEqual(['tasfiye', d2.tasfiye, 'mark-canli'])
  })

  it('funding anı geçti ama olay işlenmediyse karar verilmez: MARKET_OFFLINE (kayıt beklenir, KARAR 33)', () => {
    const { m, acil, c0 } = kur()
    const tur = acil(GECERLI)
    const d = tur.durumVerisi as P08Durum
    simdi = d.sonrakiFundingMs + 3_000
    const c = { ...c0, zamanMs: d.sonrakiFundingMs + 2_000, mark: { ...c0.mark!, zamanMs: d.sonrakiFundingMs + 2_000 } }
    expect(() => p08Karar(m, { turId: tur.id, govde: { karar: { islem: 'kapat' } }, canli: c, dakikaMumlari: [] })).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE' }))
    expect(tur.durum).toBe('ACIK')
  })

  it('kaldıraç: aynı değer no-op · aralık dışı red · çizgi şimdiki MARKı geçecekse RED, durum değişmez', () => {
    const x = vektor('long-10x-kaldirac-40x-tasfiye')
    const m = yeniMotor()
    const sefer = seferAc(m, 100_000)
    const tur = ac(m, sefer.id, x.girdi)
    const k = x.girdi.kararlar[0]!
    const c = canliAn(k.ms, { aralik: true })
    simdi = c.zamanMs + 1_000
    const karar = (kaldirac: number, mark = c.mark!.fiyat) =>
      p08Karar(m, { turId: tur.id, govde: { karar: { islem: 'kaldirac', kaldirac } }, canli: { ...c, mark: { ...c.mark!, fiyat: mark } }, dakikaMumlari: girdiler(tur.dolumlar[0]!.zamanMs, x.girdi.girisMs, k.ms - 2 * DK) })
    expect(() => karar(51)).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    expect(() => karar(50, tasfiyeFiyati('long', (tur.durumVerisi as P08Durum).giris, 50, 0.004))).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    expect(karar(10).durum).toBe('ACIK')
    const d = tur.durumVerisi as P08Durum
    expect([d.kaldirac, d.kaldiracDegisimleri.length, tur.dolumlar.length]).toEqual([10, 0, 1]) // değişim dolum değil, ücret yok
  })
})

// ─── K · kural sınırları + kaynak izi ───────────────────────────────────────

describe('K · kural sınırları ve sabitler', () => {
  it('kural sınırı: mark TAM çizgide → tasfiye (pilot `p<=P.liq`)', () => {
    const v = vektor('long-50x-100-tasfiye')
    const m = yeniMotor()
    const sefer = seferAc(m, 100_000)
    const tur = ac(m, sefer.id, v.girdi)
    const d = tur.durumVerisi as P08Durum
    const c0 = canliAn(v.girdi.girisMs)
    simdi += 10_000
    p08Karar(m, { turId: tur.id, govde: { karar: { islem: 'kapat' } }, canli: { ...c0, zamanMs: simdi - 1_000, mark: { ...c0.mark!, fiyat: d.tasfiye, zamanMs: simdi - 1_000 } }, dakikaMumlari: [] })
    expect(sonucu(tur).kapanis).toBe('tasfiye')
  })

  it('her sabit ve kural izi kayıtta; funding FNV27F6M + perp FK0Z4763 GERCEK_DUNYA DOGRULANDI; LKQGRXRH READER_KARARI (KARAR 41)', () => {
    const kayit = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/kaynak-izi/kayit.json'), 'utf8')) as { kayitlar: Array<{ kod: string; tur: string; durum: string; kaynak: { url: string | null; karar_satiri: string | null } }> }
    const k = new Map(kayit.kayitlar.map((x) => [x.kod, x]))
    for (const [ad, s] of Object.entries(P08_SABITLERI)) {
      expect(s.kaynakIzi).toMatch(/^[A-Z]{2}[0-9A-HJKMNP-TV-Z]{6}$/)
      expect({ ad, var: k.has(s.kaynakIzi) }).toEqual({ ad, var: true })
    }
    for (const kod of Object.values(P08_KURAL_IZLERI)) expect({ kod, var: k.has(kod) }).toEqual({ kod, var: true })
    for (const kod of ['FNV27F6M', 'FK0Z4763']) expect([k.get(kod)!.tur, k.get(kod)!.durum]).toEqual(['GERCEK_DUNYA', 'DOGRULANDI'])
    expect(k.get('FNV27F6M')!.kaynak.url).toMatch(/binance\.com\/en\/support\/faq\/.*360033525031/)
    expect(k.get('LKQGRXRH')!.durum).toBe('READER_KARARI')
    expect(k.get('LKQGRXRH')!.kaynak.karar_satiri).toMatch(/KARAR 41/)
    expect(P08_SABITLERI.BAL0!.deger).toBe(1000) // KARAR 10: P08 başlangıç bakiyesi olduğu gibi kalır
  })

  it('kalıp sözleşmesi: id, canlı fiyat ister, 1m aralık, giriş dolumu perp son işlemden', () => {
    expect(tasfiyeKalibi.id).toBe('tasfiye')
    expect(tasfiyeKalibi.canliFiyatGerekir).toBe(true)
    const tur = kos(vektor('long-1x-50-cizgisiz-funding'))
    expect([tur.aralik, tur.sembol]).toEqual(['1m', 'BTCUSDT'])
    expect(tur.dolumlar[0]!.kaynak).toMatch(/^perp-son-islem:\d+$/)
    expect(new TrainHatasi('ROUND_CLOSED', 'x').http).toBe(409)
  })
})

/**
 * TRAIN · TS-2g KALIP `tasfiye` (P08 · T004) NÖBETİ (2026-10-02, dal `sk-train-p08`)
 * TRAIN-MIMARI-NOTU §3.6 (tablo satırı `tasfiye`) · §7 · DERSLER KARAR 3 / 10 / 34 · LKQGRXRH.
 *
 *  V — vektörler (`tests/sk/train/vektorler/p08.json`): beklenen = PİLOT
 *      SAYFASININ KENDİ hesabı (başsız Chrome, gerçek BTCUSDT mumları). Para
 *      (çizgi, ücretler, brüt, net, kalan bakım) pilotla cent cent; ATR'ye
 *      bağlı alanlar Wilder (KARAR 34) — pilotun SMA14'ü vektörde ayrı alan,
 *      denetim izi; kural değişmez.
 *  S — iflas seferi: ardışık 5 gerçek tasfiye → $2,50 < en ucuz açılış → IFLAS.
 *  T — saat toplama: açık turda 1m → 1h = Binance 1h (gerçek), ATR `atr.ts`ten
 *      yenilenir; toplanamayan saat ATR'yi DONDURUR (`kesik`), uydurmaz.
 *  U — uç işleyicisi: katı gövde, MARKET_OFFLINE, tek pozisyon, idemKey,
 *      oyuncu yokken sunucu kapatır, karar öncesi mum işlenir (ROUND_CLOSED),
 *      canlı fiyat çizgiyi geçmişse önce tasfiye.
 *  K — kural sınırları + sabitlerin kaynak izi.
 */
import fs from 'fs'
import path from 'path'

import type { Mum } from '../../src/features/market/klines.service'
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat'
import { BellekTurMotoru, TrainHatasi, bitenDeneyimMi, type BellekTur, type CanliFiyat, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz'
import {
  P08_SABITLERI,
  enUcuzAcmaP1x,
  p08BaslangicP1x,
  p08Karar,
  p08TurAc,
  tasfiyeKalibi,
  type P08Durum,
} from '../../src/features/sk-train/kalip/tasfiye'

const KOK = path.join(__dirname, '../..')
type Satir = [number, string, string, string, string, number]
interface Vektor {
  ad: string
  girdi: {
    yon: 'long' | 'short'
    kaldirac: number
    teminat: number
    bakiyeP1x: number
    giris: { zamanMs: number; fiyat: number }
    kaldiracDegisimi?: { zamanMs: number; kaldirac: number; fiyat: number }
    kapat?: { zamanMs: number; fiyat: number }
    saatMumu: [number, number, number, number, number, number]
    atrPenceresiSonMs: number
  }
  pilot: {
    tasfiyeFiyati: number
    sonTasfiyeFiyati: number
    kaldirac: number
    teminat: number
    openFee: number
    closeFee: number
    gross: number
    share: number
    net: number
    kapanis: 'tasfiye' | 'kapat'
    cikis: number
    cikisMs: number
    tasfiyeMumuMs: number | null
    basaBas: { x: number; d: number; p: number; atr: number }
    kaldiracDegisimi: { sonra: { L: number; M: number; liq: number }; kisildi: boolean } | null
  }
  atr: Record<'acilis' | 'son' | 'enYakinAtr' | 'uyarildi' | 'erken' | 'basaBasAtr', { pilotSma14: number | boolean; wilder14: number | boolean }> & {
    acilisMesafesi: { pilotSma14: { abs: number; pct: number; atr: number }; wilder14: { abs: number; pct: number; atr: number } }
  }
}
const VEKTOR = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p08.json'), 'utf8')) as {
  pilot: { sabitler: { FEE: number; MMR: number } }
  mumlar1h: Satir[]
  mumlar1m: Satir[]
  vektorler: Vektor[]
  iflasSeferi: { baslangicP1x: number; turlar: Vektor[]; beklenenBakiyeP1x: number }
}
const mum = (r: Satir): Mum => ({ openTime: r[0], open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: 0, closeTime: r[5] })
const H1 = VEKTOR.mumlar1h.map(mum)
const M1 = VEKTOR.mumlar1m.map(mum)
const DK = 60_000
const SAAT = 3_600_000

/** Pilot $ → cent (simetrik; testin kendi dönüşümü, modülden alınmaz). */
const cent = (usd: number) => {
  const v = Math.sign(usd) * Math.round(Math.abs(usd) * 100)
  return v === 0 ? 0 : v
}

/** Giriş anında: kapanmış son 59 saat (gerçek Binance 1h) + oluşan saatin o anki hâli. */
function saatlikMumlar(v: Vektor, ozet = true): Mum[] {
  const t = v.girdi.giris.zamanMs
  const kapanmis = H1.filter((m) => m.closeTime < t).slice(-59)
  expect(kapanmis).toHaveLength(59)
  expect(kapanmis[kapanmis.length - 1]!.openTime).toBe(v.girdi.atrPenceresiSonMs)
  const s = v.girdi.saatMumu
  return ozet ? [...kapanmis, { openTime: s[0], open: s[1], high: s[2], low: s[3], close: s[4], volume: 0, closeTime: s[5] }] : kapanmis
}
const dakikalar = (bas: number, son: number) => M1.filter((m) => m.openTime >= bas && m.openTime <= son)

let simdi = 0
const yeniMotor = () => new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [tasfiyeKalibi] })
const canli = (fiyat: number, zamanMs: number): CanliFiyat => ({ sembol: 'BTCUSDT', fiyat, zamanMs })
/** Sefer uzunluğu (hedefTur) içeriğin işi (TS-3, pilotta yok) — burada sınırsız. */
/**
 * Vektörler pilotun KENDİ sabitleriyle üretildi (MMR 0.005). Ürün sabiti KARAR 40 ile 0.004 (ölçülen
 * gerçek); vektör yeniden üretimi P08-perp diliminde (perp + mark + funding). O güne dek vektör
 * oynatımı pilotun MMR'siyle (`pilotMmr`, KARAR 34 emsali ayrı alan) — kural/formül aynı.
 */
const PILOT_SABITLERI: DersSabitleri = { ...P08_SABITLERI, MMR: { deger: VEKTOR.pilot.sabitler.MMR, kaynakIzi: 'MJDHV22M' } }
const seferAc = (m: BellekTurMotoru, baslangicP1x: number) =>
  m.seferAc({ userId: 'u1', dersId: 'P08', icerikSurumu: 1, baslangicP1x, hedefTur: 1000, sabitler: PILOT_SABITLERI })

/** Vektörü uçtan uca koş: aç → (kaldıraç) → kapat | sunucu tasfiyesi. */
function kos(v: Vektor, m = yeniMotor(), seferId?: string, parcali = false): BellekTur {
  const g = v.girdi
  const sefer = seferId ? m.seferler.get(seferId)! : seferAc(m, g.bakiyeP1x)
  simdi = g.giris.zamanMs + 1_000
  const tur = p08TurAc(m, {
    seferId: sefer.id, govde: { kalip: 'tasfiye', karar: { yon: g.yon, kaldirac: g.kaldirac, teminat: g.teminat } },
    canli: canli(g.giris.fiyat, g.giris.zamanMs), saatlikMumlar: saatlikMumlar(v), simdiMs: simdi, idemKey: `${v.ad}:ac`,
  })
  expect(tur.durum).toBe('ACIK')
  const hs = g.saatMumu[0]
  if (g.kaldiracDegisimi) {
    simdi = g.kaldiracDegisimi.zamanMs + 1_000
    p08Karar(m, {
      turId: tur.id, govde: { karar: { islem: 'kaldirac', kaldirac: g.kaldiracDegisimi.kaldirac } },
      canli: canli(g.kaldiracDegisimi.fiyat, g.kaldiracDegisimi.zamanMs), dakikaMumlari: dakikalar(hs, g.kaldiracDegisimi.zamanMs - DK),
    })
    expect(tur.durum).toBe('ACIK')
  }
  if (g.kapat) {
    simdi = g.kapat.zamanMs + 1_000
    return p08Karar(m, {
      turId: tur.id, govde: { karar: { islem: 'kapat' } }, canli: canli(g.kapat.fiyat, g.kapat.zamanMs),
      dakikaMumlari: dakikalar(hs, g.kapat.zamanMs - DK),
    })
  }
  // Oyuncu yok: sunucu kapanmış 1m mumlarla yürütür (KARAR 5).
  const son = v.pilot.tasfiyeMumuMs!
  const liste = dakikalar(hs, son)
  if (parcali) {
    for (const x of liste) {
      simdi = x.closeTime + 5_001
      m.mumlariIsle(tur.id, [x])
    }
  } else {
    simdi = son + DK + 5_000
    m.mumlariIsle(tur.id, liste)
  }
  return tur
}

function sonucu(t: BellekTur) {
  return t.sonuc as Record<string, any>
}

// ─── V · vektörler ──────────────────────────────────────────────────────────

describe('V · P08 vektörleri = pilot sayfasının kendi hesabı (gerçek mumlar)', () => {
  it('vektör seti: ≥ 5, sınır durumları dahil; pilot sabitleri = ders sabitleri', () => {
    expect(VEKTOR.vektorler.length).toBeGreaterThanOrEqual(5)
    const ad = VEKTOR.vektorler.map((v) => v.ad)
    for (const parca of ['tasfiye', 'kapat', 'kaldirac', 'cizgisiz', 'kil-payi', 'kisilan']) expect(ad.some((a) => a.includes(parca))).toBe(true)
    expect(VEKTOR.pilot.sabitler.FEE).toBe(P08_SABITLERI.FEE!.deger)
    expect(VEKTOR.pilot.sabitler.MMR).toBe(0.005) // pilotMmr (ayrı alan)
    expect(P08_SABITLERI.MMR!.deger).toBe(0.004) // KARAR 40 · MJDHV22M DOGRULANDI
  })

  for (const v of (VEKTOR.vektorler as Vektor[])) {
    it(`${v.ad}`, () => {
      const m = yeniMotor()
      const tur = kos(v, m)
      const p = v.pilot
      const s = sonucu(tur)
      const d = tur.durumVerisi as P08Durum
      expect(tur.durum).toBe('KAPANDI')
      expect(s.kapanis).toBe(p.kapanis === 'tasfiye' ? 'tasfiye' : 'oyuncu')
      expect(tur.kapatan).toBe(p.kapanis === 'tasfiye' ? 'SUNUCU' : 'OYUNCU')
      // çizgi ve kaldıraç (pilot `liqOf` / `changeLev`)
      expect(s.tasfiyeFiyati).toBe(p.sonTasfiyeFiyati)
      expect(s.kaldirac).toBe(p.kaldirac)
      expect(d.teminat).toBeCloseTo(p.teminat, 9)
      // dolumlar: giriş canlı fiyattan, çıkış (kapanış fiyatı | tam çizgi); her biri %0,1 (KARAR 3)
      expect(tur.dolumlar).toHaveLength(2)
      const [giris, cikis] = tur.dolumlar
      expect(giris!.fiyat).toBe(v.girdi.giris.fiyat)
      expect(giris!.adet).toBeCloseTo((v.girdi.teminat * v.girdi.kaldirac) / v.girdi.giris.fiyat, 12)
      expect(giris!.yon).toBe(v.girdi.yon === 'long' ? 'BUY' : 'SELL')
      expect(giris!.ucretP1x).toBe(cent(p.openFee))
      expect(cikis!.fiyat).toBe(p.cikis)
      expect(cikis!.zamanMs).toBe(p.cikisMs)
      expect(cikis!.yon).toBe(v.girdi.yon === 'long' ? 'SELL' : 'BUY')
      expect(cikis!.ucretP1x).toBe(cent(p.closeFee))
      expect(cikis!.kaynak).toBe(p.kapanis === 'tasfiye' ? `mum-1m:${p.tasfiyeMumuMs}` : 'canli-1s')
      expect(tur.ucretP1x).toBe(cent(p.openFee) + cent(p.closeFee))
      // döküm: brüt − ücretler = net; tasfiyede net = −teminat − açılış ücreti, teminat = kayıp + çıkış ücreti + kalan bakım
      expect(s.brutP1x).toBe(cent(p.gross))
      expect(s.cikisUcretiP1x).toBe(cent(p.closeFee))
      if (p.kapanis === 'tasfiye') {
        expect(tur.netP1x).toBe(cent(p.net))
        expect(tur.netP1x).toBe(-cent(p.teminat) - cent(p.openFee))
        expect(Math.abs(s.kalanBakimP1x - p.share * 100)).toBeLessThanOrEqual(1)
        expect(-s.brutP1x + s.cikisUcretiP1x + s.kalanBakimP1x).toBe(s.teminatP1x)
        expect(s.geriOdemeP1x).toBe(0)
        expect(s.enYakinAtr).toBe(0)
      } else {
        expect(tur.netP1x).toBe(s.brutP1x - s.acilisUcretiP1x - s.cikisUcretiP1x)
        expect(Math.abs(tur.netP1x! - p.net * 100)).toBeLessThanOrEqual(1)
        expect(s.kalanBakimP1x).toBe(0)
      }
      expect(m.seferler.get(tur.seferId)!.bakiyeP1x).toBe(v.girdi.bakiyeP1x + tur.netP1x!)
      // başa baş (pilot `beOf`; ATR biriminde Wilder)
      expect(s.basaBas.fiyat).toBe(p.basaBas.x)
      expect(s.basaBas.yuzde).toBeCloseTo(p.basaBas.p, 12)
      expect(s.basaBas.atr).toBeCloseTo(v.atr.basaBasAtr.wilder14 as number, 9)
      // ATR (KARAR 34): Wilder; pilot SMA ayrı alan, farklı (denetim izi)
      expect(s.atr.acilis).toBeCloseTo(v.atr.acilis.wilder14 as number, 9)
      expect(s.atr.son).toBeCloseTo(v.atr.son.wilder14 as number, 9)
      expect(s.atr.kesik).toBe(false)
      expect(s.atr.acilis).not.toBeCloseTo(v.atr.acilis.pilotSma14 as number, 2)
      expect(s.acilisMesafesi.abs).toBeCloseTo(v.atr.acilisMesafesi.wilder14.abs, 9)
      expect(s.acilisMesafesi.pct).toBeCloseTo(v.atr.acilisMesafesi.wilder14.pct, 12)
      expect(s.acilisMesafesi.atr).toBeCloseTo(v.atr.acilisMesafesi.wilder14.atr, 9)
      expect(s.enYakinAtr).toBeCloseTo(v.atr.enYakinAtr.wilder14 as number, 9)
      expect(s.uyarildi).toBe(v.atr.uyarildi.wilder14)
      expect(s.erken).toBe(v.atr.erken.wilder14)
      // kaldıraç değişimi (pilot `changeLev`: kısma, yeni çizgi, teminat bakiyeye)
      if (p.kaldiracDegisimi) {
        expect(s.kaldiracDegisti).toBe(true)
        const k = d.kaldiracDegisimleri[0]!
        expect(k.sonraki).toBe(p.kaldiracDegisimi.sonra.L)
        expect(k.kisildi).toBe(p.kaldiracDegisimi.kisildi)
        expect(k.teminatSonra).toBeCloseTo(p.kaldiracDegisimi.sonra.M, 9)
        expect(k.tasfiyeSonra).toBe(p.kaldiracDegisimi.sonra.liq)
      } else {
        expect(s.kaldiracDegisti).toBe(false)
      }
      expect(s.sureMs).toBe(p.cikisMs - v.girdi.giris.zamanMs)
      expect(s.kaynakIzleri.tasfiyeCikisUcreti).toBe('LKQGRXRH')
      // seri/ödül: oyuncunun açtığı ve gerçek mumla kapanan tur biter (§3.9)
      expect(bitenDeneyimMi(tur)).toBe(true)
    })
  }

  it('sınır durumları vektörde: çizgisiz 1× (çizgi 0), kıl payı (değmeden < 1 ATR, ERKEN), kısılan kaldıraç (13×)', () => {
    const v = (ad: string) => VEKTOR.vektorler.find((x) => x.ad.includes(ad))!
    expect(v('cizgisiz').pilot.tasfiyeFiyati).toBe(0)
    const kil = v('kil-payi')
    expect(kil.pilot.kapanis).toBe('kapat')
    expect(kil.atr.uyarildi.wilder14).toBe(true)
    expect(kil.atr.erken.wilder14).toBe(true)
    expect(kil.atr.enYakinAtr.wilder14 as number).toBeGreaterThan(0)
    expect(kil.atr.enYakinAtr.wilder14 as number).toBeLessThan(0.1)
    expect(v('kisilan').pilot.kaldiracDegisimi!.kisildi).toBe(true)
    expect(v('kisilan').pilot.kaldiracDegisimi!.sonra.L).toBe(13)
  })
})

// ─── S · iflas seferi ───────────────────────────────────────────────────────

describe('S · iflas seferi (ardışık gerçek tasfiyeler)', () => {
  it('BAL0 1000 → 737,50 → 475 → 212,50 → 107,50 → 2,50 → IFLAS; sonra yeni tur CAMPAIGN_CLOSED', () => {
    const m = yeniMotor()
    const sefer = seferAc(m, p08BaslangicP1x(P08_SABITLERI))
    expect(sefer.bakiyeP1x).toBe(VEKTOR.iflasSeferi.baslangicP1x)
    let beklenen = sefer.bakiyeP1x
    VEKTOR.iflasSeferi.turlar.forEach((v, i) => {
      expect(v.girdi.bakiyeP1x).toBe(beklenen)
      const tur = kos(v, m, sefer.id)
      expect(tur.durum).toBe('KAPANDI')
      expect(sonucu(tur).kapanis).toBe('tasfiye')
      expect(tur.netP1x).toBe(cent(v.pilot.net))
      beklenen += tur.netP1x!
      expect(sefer.bakiyeP1x).toBe(beklenen)
      expect(sefer.durum).toBe(i < VEKTOR.iflasSeferi.turlar.length - 1 ? 'ACIK' : 'IFLAS')
    })
    expect(sefer.bakiyeP1x).toBe(VEKTOR.iflasSeferi.beklenenBakiyeP1x)
    expect(sefer.bakiyeP1x).toBeLessThan(enUcuzAcmaP1x(P08_SABITLERI))
    expect(enUcuzAcmaP1x(P08_SABITLERI)).toBe(5_005)
    const v = VEKTOR.vektorler[0]!
    simdi = v.girdi.giris.zamanMs + 1_000
    expect(() =>
      p08TurAc(m, {
        seferId: sefer.id, govde: { kalip: 'tasfiye', karar: { yon: 'long', kaldirac: 1, teminat: 50 } },
        canli: canli(v.girdi.giris.fiyat, v.girdi.giris.zamanMs), saatlikMumlar: saatlikMumlar(v), simdiMs: simdi, idemKey: 'iflas-sonrasi',
      }),
    ).toThrow(expect.objectContaining({ kod: 'CAMPAIGN_CLOSED' }))
  })

  it('bakiye seçilen teminat + ücreti karşılamıyorsa açılmaz (pilot `openPos`), daha küçüğü açılır', () => {
    const m = yeniMotor()
    const sefer = seferAc(m, 21_250) // $212,50: $250 teminat + $12,50 ücret = 262,50 > 212,50
    const v = VEKTOR.vektorler[0]!
    simdi = v.girdi.giris.zamanMs + 1_000
    const ac = (teminat: number, idemKey: string) =>
      p08TurAc(m, {
        seferId: sefer.id, govde: { kalip: 'tasfiye', karar: { yon: 'long', kaldirac: 50, teminat } },
        canli: canli(v.girdi.giris.fiyat, v.girdi.giris.zamanMs), saatlikMumlar: saatlikMumlar(v), simdiMs: simdi, idemKey,
      })
    expect(() => ac(250, 'a')).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    expect(m.turlar.size).toBe(0)
    expect(ac(100, 'b').durum).toBe('ACIK')
  })
})

// ─── T · saat toplama + ATR yenileme ────────────────────────────────────────

describe('T · açık turda 1m → 1h toplama = Binance 1h; ATR atr.ts', () => {
  const v = VEKTOR.vektorler.find((x) => x.ad === 'long-50x-100-tasfiye')!

  it('iki saat sınırı: toplanan saatler Binance 1h ile birebir (OHLC), ATR yenilenir', () => {
    const tur = kos(v)
    const d = tur.durumVerisi as P08Durum
    expect(d.yeniSaatler.length).toBe(2)
    for (const s of d.yeniSaatler) {
      const b = H1.find((h) => h.openTime === s[0])!
      expect([s[1], s[2], s[3], s[4], s[5]]).toEqual([b.open, b.high, b.low, b.close, b.closeTime])
    }
    expect(d.atr).not.toBe(d.atrAcilis)
    expect(d.atrMumMs).toBe(d.yeniSaatler[1]![0])
  })

  it('dakika dakika işlemek (worker) tek seferde işlemekle aynı sonucu verir', () => {
    const tek = kos(v)
    const parca = kos(v, yeniMotor(), undefined, true)
    expect(parca.sonuc).toEqual(tek.sonuc)
    expect(parca.dolumlar).toEqual(tek.dolumlar)
    expect(parca.netP1x).toBe(tek.netP1x)
  })

  it('mumlar yalnız açılış dakikasından gelse de oluşan saatin açılış hâli (1h çekimi) saati tamamlar → ATR yenilenir', () => {
    const m = yeniMotor()
    const sefer = seferAc(m, 100_000)
    simdi = v.girdi.giris.zamanMs + 1_000
    const tur = p08TurAc(m, {
      seferId: sefer.id, govde: { kalip: 'tasfiye', karar: { yon: 'long', kaldirac: 50, teminat: 100 } },
      canli: canli(v.girdi.giris.fiyat, v.girdi.giris.zamanMs), saatlikMumlar: saatlikMumlar(v), simdiMs: simdi, idemKey: 't',
    })
    simdi = v.pilot.tasfiyeMumuMs! + DK + 5_000
    m.mumlariIsle(tur.id, dakikalar(v.girdi.giris.zamanMs, v.pilot.tasfiyeMumuMs!))
    const s = sonucu(tur)
    expect(s.atr.kesik).toBe(false)
    expect(s.atr.son).toBeCloseTo(v.atr.son.wilder14 as number, 9)
    const ilkSaat = (tur.durumVerisi as P08Durum).yeniSaatler[0]!
    const b = H1.find((h) => h.openTime === ilkSaat[0])!
    expect([ilkSaat[1], ilkSaat[2], ilkSaat[3], ilkSaat[4]]).toEqual([b.open, b.high, b.low, b.close])
  })

  it('oluşan saatin açılış hâli yoksa o saat toplanamaz → ATR DONAR, `kesik` (uydurma mum yok); para aynı', () => {
    const m = yeniMotor()
    const sefer = seferAc(m, 100_000)
    simdi = v.girdi.giris.zamanMs + 1_000
    const tur = p08TurAc(m, {
      seferId: sefer.id, govde: { kalip: 'tasfiye', karar: { yon: 'long', kaldirac: 50, teminat: 100 } },
      canli: canli(v.girdi.giris.fiyat, v.girdi.giris.zamanMs), saatlikMumlar: saatlikMumlar(v, false), simdiMs: simdi, idemKey: 'k',
    })
    simdi = v.pilot.tasfiyeMumuMs! + DK + 5_000
    m.mumlariIsle(tur.id, dakikalar(v.girdi.giris.zamanMs, v.pilot.tasfiyeMumuMs!))
    const s = sonucu(tur)
    expect(s.atr.kesik).toBe(true)
    expect(s.atr.son).toBe(s.atr.acilis)
    expect(tur.netP1x).toBe(cent(v.pilot.net))
  })
})

// ─── U · uç işleyicisi ──────────────────────────────────────────────────────

describe('U · uç işleyicisi (gövde Zod) — bellek içi tur motoruna karşı', () => {
  const v = VEKTOR.vektorler.find((x) => x.ad === 'long-50x-100-tasfiye')!
  const kur = () => {
    const m = yeniMotor()
    const sefer = seferAc(m, 100_000)
    simdi = v.girdi.giris.zamanMs + 1_000
    const ac = (karar: unknown, o: { idemKey?: string; kalip?: string; canliFiyat?: CanliFiyat | null; saatlik?: Mum[] } = {}) =>
      p08TurAc(m, {
        seferId: sefer.id, govde: { kalip: o.kalip ?? 'tasfiye', karar },
        canli: o.canliFiyat === undefined ? canli(v.girdi.giris.fiyat, v.girdi.giris.zamanMs) : o.canliFiyat,
        saatlikMumlar: o.saatlik ?? saatlikMumlar(v), simdiMs: simdi, idemKey: o.idemKey ?? 'u',
      })
    return { m, sefer, ac }
  }
  const GECERLI = { yon: 'long', kaldirac: 50, teminat: 100 }

  it('katı gövde: istemci `baglam` gönderemez; kaldıraç 1–50 tamsayı; teminat yalnız 50/100/250; yön; kalıp', () => {
    const { m, ac } = kur()
    const kotu: unknown[] = [
      { ...GECERLI, baglam: { bakiyeP1x: 99_999_999, atrMumlari: [], saatMumu: null } },
      { ...GECERLI, kaldirac: 51 },
      { ...GECERLI, kaldirac: 0 },
      { ...GECERLI, kaldirac: 2.5 },
      { ...GECERLI, teminat: 75 },
      { ...GECERLI, yon: 'up' },
      { yon: 'long', kaldirac: 50 },
    ]
    kotu.forEach((k, i) => expect(() => ac(k, { idemKey: `k${i}` })).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' })))
    expect(() => ac(GECERLI, { kalip: 'tp-sl-tur' })).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    expect(() => p08TurAc(m, { seferId: [...m.seferler.keys()][0]!, govde: { karar: GECERLI }, canli: null, saatlikMumlar: [], simdiMs: simdi, idemKey: 'z' }))
      .toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    expect(m.turlar.size).toBe(0)
  })

  it('MARKET_OFFLINE: canlı fiyat yok/bayat · ATR için kapanmış saat yetmez · saatler ardışık değil', () => {
    const { m, ac } = kur()
    expect(() => ac(GECERLI, { canliFiyat: null })).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE' }))
    expect(() => ac(GECERLI, { canliFiyat: canli(v.girdi.giris.fiyat, simdi - TAZE_MS - 1) })).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE' }))
    expect(() => ac(GECERLI, { saatlik: saatlikMumlar(v).slice(-15) })).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE' })) // 14 kapanmış + oluşan
    const delikli = saatlikMumlar(v)
    delikli.splice(30, 1)
    expect(() => ac(GECERLI, { saatlik: delikli })).toThrow(expect.objectContaining({ kod: 'MARKET_OFFLINE' }))
    expect(m.turlar.size).toBe(0)
    expect(ac(GECERLI, { saatlik: saatlikMumlar(v).slice(-16) }).durum).toBe('ACIK') // 15 kapanmış: Wilder(14) var
  })

  it('tek pozisyon: açıkken ikincisi açılmaz; aynı idemKey ilk turu döner (yan etki yok)', () => {
    const { m, ac } = kur()
    const t1 = ac(GECERLI, { idemKey: 'bir' })
    expect(ac({ yon: 'short', kaldirac: 5, teminat: 50 }, { idemKey: 'bir' })).toBe(t1)
    expect(() => ac({ yon: 'short', kaldirac: 5, teminat: 50 }, { idemKey: 'iki' })).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION', ayrinti: { acikTurId: t1.id } }))
    expect(m.turlar.size).toBe(1)
  })

  it('oyuncu yokken çizgiye değildiyse karar gelmez: önce mumlar işlenir → sunucu tasfiyesi, sonra ROUND_CLOSED', () => {
    const { m, ac } = kur()
    const tur = ac(GECERLI)
    const son = v.pilot.tasfiyeMumuMs!
    simdi = son + 2 * DK + 1_000
    const sonraki = M1.find((x) => x.openTime === son)! // tasfiye mumunun kapanışı canlı fiyat olarak (gerçek işlem fiyatı)
    expect(() =>
      p08Karar(m, { turId: tur.id, govde: { karar: { islem: 'kapat' } }, canli: canli(sonraki.close, son + 2 * DK), dakikaMumlari: dakikalar(v.girdi.saatMumu[0], son + DK) }),
    ).toThrow(expect.objectContaining({ kod: 'ROUND_CLOSED' }))
    expect(tur.durum).toBe('KAPANDI')
    expect(tur.kapatan).toBe('SUNUCU')
    expect(sonucu(tur).kapanis).toBe('tasfiye')
    expect(tur.netP1x).toBe(cent(v.pilot.net))
  })

  it('canlı fiyat çizgiyi geçmişse oyuncunun "kapat"ı değil borsanın tasfiyesi olur (pilot `onTick`), tam çizgide', () => {
    const { m, ac } = kur()
    const tur = ac(GECERLI)
    const son = v.pilot.tasfiyeMumuMs!
    const degen = M1.find((x) => x.openTime === son)!
    simdi = son + 31_000
    const s = p08Karar(m, { turId: tur.id, govde: { karar: { islem: 'kapat' } }, canli: canli(degen.low, son + 30_000), dakikaMumlari: dakikalar(v.girdi.saatMumu[0], son - DK) })
    expect(degen.low).toBeLessThanOrEqual(v.pilot.sonTasfiyeFiyati)
    expect(sonucu(s).kapanis).toBe('tasfiye')
    expect(s.dolumlar[1]!.fiyat).toBe(v.pilot.sonTasfiyeFiyati)
    expect(s.dolumlar[1]!.kaynak).toBe('canli-1s')
    expect(s.netP1x).toBe(cent(v.pilot.net))
  })

  it('kaldıraç: aynı değer no-op · aralık dışı red · çizgi şimdiki fiyatı geçecekse RED, durum değişmez', () => {
    const v3 = VEKTOR.vektorler.find((x) => x.ad.includes('kaldirac-tasfiye'))!
    const m = yeniMotor()
    const sefer = seferAc(m, 100_000)
    simdi = v3.girdi.giris.zamanMs + 1_000
    const tur = p08TurAc(m, {
      seferId: sefer.id, govde: { kalip: 'tasfiye', karar: { yon: 'long', kaldirac: 10, teminat: 100 } },
      canli: canli(v3.girdi.giris.fiyat, v3.girdi.giris.zamanMs), saatlikMumlar: saatlikMumlar(v3), simdiMs: simdi, idemKey: 'k',
    })
    const d0 = tur.durumVerisi as P08Durum
    const liq50 = (v3.girdi.giris.fiyat * (1 - 1 / 50)) / (1 - 0.005)
    // gerçek bir dakika: açılışı 50× çizgisinin altında, 10× çizgisinin üstünde
    const an = M1.find((x) => x.openTime > v3.girdi.giris.zamanMs && x.openTime < v3.pilot.tasfiyeMumuMs! && x.open <= liq50 && x.open > d0.tasfiye)!
    expect(an).toBeDefined()
    const karar = (kaldirac: number) => {
      simdi = an.openTime + 1_000
      return p08Karar(m, { turId: tur.id, govde: { karar: { islem: 'kaldirac', kaldirac } }, canli: canli(an.open, an.openTime), dakikaMumlari: dakikalar(v3.girdi.saatMumu[0], an.openTime - DK) })
    }
    expect(() => karar(50)).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    expect(() => karar(51)).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION' }))
    expect(karar(10).durum).toBe('ACIK')
    const d = tur.durumVerisi as P08Durum
    expect(d.kaldirac).toBe(10)
    expect(d.kaldiracDegisimleri).toHaveLength(0)
    expect(tur.dolumlar).toHaveLength(1) // kaldıraç değişimi dolum değil, ücret yok
  })
})

// ─── K · kural sınırları + kaynak izi ───────────────────────────────────────

describe('K · kural sınırları ve sabitler', () => {
  const v = VEKTOR.vektorler.find((x) => x.ad === 'long-50x-100-tasfiye')!

  it('kural sınırı: canlı fiyat TAM çizgide → tasfiye (pilot `p<=P.liq` / `c.l<=P.liq`)', () => {
    const m = yeniMotor()
    const sefer = seferAc(m, 100_000)
    simdi = v.girdi.giris.zamanMs + 1_000
    const tur = p08TurAc(m, {
      seferId: sefer.id, govde: { kalip: 'tasfiye', karar: { yon: 'long', kaldirac: 50, teminat: 100 } },
      canli: canli(v.girdi.giris.fiyat, v.girdi.giris.zamanMs), saatlikMumlar: saatlikMumlar(v), simdiMs: simdi, idemKey: 'e',
    })
    const cizgi = (tur.durumVerisi as P08Durum).tasfiye
    simdi += 10_000
    p08Karar(m, { turId: tur.id, govde: { karar: { islem: 'kapat' } }, canli: canli(cizgi, simdi - 1_000), dakikaMumlari: [] })
    expect(sonucu(tur).kapanis).toBe('tasfiye')
  })

  it('her sabit kaynak izi taşır ve kod kayıtta var; tasfiye çıkış ücreti izi LKQGRXRH', () => {
    const kayit = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/kaynak-izi/kayit.json'), 'utf8')) as { kayitlar: Array<{ kod: string }> }
    const kodlar = new Set(kayit.kayitlar.map((k) => k.kod))
    for (const [ad, s] of Object.entries(P08_SABITLERI)) {
      expect(s.kaynakIzi).toMatch(/^[A-Z]{2}[0-9A-HJKMNP-TV-Z]{6}$/)
      expect({ ad, var: kodlar.has(s.kaynakIzi) }).toEqual({ ad, var: true })
    }
    for (const kod of ['LKQGRXRH', 'LKP727M5', 'MJDHV22M', 'EK1N4HZ1', 'UCT88WB1', 'AT5HM347']) expect(kodlar.has(kod)).toBe(true)
    expect(P08_SABITLERI.BAL0!.deger).toBe(1000) // KARAR 10: P08 başlangıç bakiyesi olduğu gibi kalır
  })

  it('kalıp `TrainKalibi` sözleşmesi: id, canlı fiyat ister, 1m aralık, giriş dolumu canlıdan', () => {
    expect(tasfiyeKalibi.id).toBe('tasfiye')
    expect(tasfiyeKalibi.canliFiyatGerekir).toBe(true)
    const tur = kos(VEKTOR.vektorler.find((x) => x.ad.includes('cizgisiz'))!)
    expect(tur.aralik).toBe('1m')
    expect(tur.sembol).toBe('BTCUSDT')
    expect(tur.dolumlar[0]!.kaynak).toBe('canli-1s')
    expect(tur).toBeInstanceOf(Object)
    expect(new TrainHatasi('ROUND_CLOSED', 'x').http).toBe(409)
  })
})

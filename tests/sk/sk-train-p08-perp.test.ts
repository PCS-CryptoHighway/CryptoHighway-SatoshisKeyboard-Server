/**
 * TRAIN · P08-perp KAYNAK + HAT NÖBETİ (2026-10-03) — DERSLER KARAR 33 · 40 · 41 · FK0Z4763 · FNV27F6M.
 *
 *  A — fapi okuyucusu (`binancePerpKaynagi`): doğru uçlar (son işlem `aggTrades?limit=1`, mark
 *      `premiumIndex`, mumlar `markPriceKlines` — son işlem mumu DEĞİL), bozuk/ağ hatası → null.
 *  G — `perpGirdisi`: mark mumları + funding olayı sırası (anı biten mum → olay → anın ötesi),
 *      kayıt yok (bekliyor) · aralık değişti (eksik) · ağ hatası (eksik) · son kayıtta canlı
 *      `nextFundingTime`. Veri: gerçek vektör kaydı (`vektorler/p08.json`).
 *  M — `markAraligi`: işlenmemiş dakikalar (≤ 3), kaynak yoksa null.
 *  H — `MumHatti` P08 yolu: tur başına; kayıt yayımlanmazsa deneme (GERI_DOLUM_DENEME) → VOID
 *      "veri yok"; kaynak yapılandırılmadıysa VOID yok; spot mum kaynağı P08'e hiç sorulmaz.
 *  K — kayıt bağı: piyasa · olay anı · görünür durum.
 *  B — X26 (DENETIM-INIS-SP15-M2 N4): P08 okumaları P15 + mark-klines ile AYNI IP sayacından atomik ayırır; tavan
 *      (`P08_FAPI_TAVANI`) ya da 429/418 beklemesi (başka yolun yazdığı dahil) → kaynağa gidilmez, null (kopuş).
 *      X50 (DENETIM-INIS-X26 N4): mum uçları da — P08 `markPriceKlines` (P08 tavanı) ve P15 `fapi/v1/klines` (P15 tavanı);
 *      ağırlık limit kademesiyle; 429 → bekleme yazılır.
 */
import fs from 'fs'
import path from 'path'

import axios from 'axios'

import type { Mum } from '../../src/features/market/klines.service'
import { FAPI_BEKLE_ANAHTARI, fapiAgirlikAnahtari } from '../../src/features/market/fapi.butce'
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit'
import { fundingOlayiMi } from '../../src/features/sk-train/kalip.arayuz'
import { GERI_DOLUM_DENEME, MumHatti, VOID_NEDENI, type HatServisi, type HatTuru, type MumKaynagi } from '../../src/features/sk-train/mum.service'
import {
  P08_FAPI_TAVANI,
  PERP_REST,
  perpIslemMumKaynagi,
  binancePerpKaynagi,
  fundingOlayi,
  fundingSatiri,
  markAraligi,
  nominalAn,
  perpGirdisi,
  perpHatKaynagi,
  type FundingKaydi,
  type PerpKaynagi,
} from '../../src/features/sk-train/perp.kaynak'

const KOK = path.join(__dirname, '../..')
const V = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p08.json'), 'utf8')) as {
  markMumlari1m: Array<[number, number, number, number, number, number]>
  funding: Array<FundingKaydi & { sonrakiAnMs: number }>
}
const DK = 60_000
const M1: Mum[] = V.markMumlari1m.map((r) => ({ openTime: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: 0, closeTime: r[5] }))
const KAYIT: FundingKaydi[] = V.funding.map((f) => ({ kayitMs: f.kayitMs, anMs: f.anMs, oran: f.oran, markPrice: f.markPrice }))
/** Vektörün dakika aralığına düşen funding anı (önündeki ve ardındaki ≥ 2 saat mum var). */
const F = KAYIT.find((f) => M1[0]!.openTime + 2 * 3_600_000 < f.anMs && f.anMs + 2 * 3_600_000 < M1[M1.length - 1]!.openTime)!

function sahte(o: { kayit?: FundingKaydi[] | null; mark?: number | null; mumlar?: Mum[] | null } = {}): PerpKaynagi & { cagri: string[] } {
  const cagri: string[] = []
  return {
    cagri,
    sonIslem: async () => null,
    mark: async () => (cagri.push('mark'), o.mark === null ? null : { fiyat: 1, zamanMs: 0, sonrakiFundingMs: o.mark ?? F.anMs + 8 * 3_600_000 }),
    markMumlari: {
      getir: async (_s, _a, bas, limit) => (cagri.push(`mum:${bas}`), o.mumlar === null ? null : (o.mumlar ?? M1).filter((m) => m.openTime >= bas).slice(0, limit)),
    },
    fundingKayitlari: async (_s, bas, son) => (cagri.push(`funding:${bas}`), o.kayit === null ? null : (o.kayit ?? KAYIT).filter((x) => x.kayitMs >= bas && x.kayitMs <= son)),
  }
}

// ─── A · fapi okuyucusu ─────────────────────────────────────────────────────

describe('A · binancePerpKaynagi: uçlar ve biçim', () => {
  afterEach(() => jest.restoreAllMocks())

  it('son işlem aggTrades?limit=1 · mark premiumIndex · mumlar markPriceKlines · funding fundingRate (anahtarsız)', async () => {
    const get = jest.spyOn(axios, 'get').mockImplementation(async (url: string) => {
      if (url.endsWith('/aggTrades')) return { data: [{ a: 3473920107, p: '84224.20', q: '0.010', T: 1790967498342 }] }
      if (url.endsWith('/premiumIndex')) return { data: { markPrice: '84211.90000000', time: 1790967497000, nextFundingTime: 1790985600000 } }
      if (url.endsWith('/fundingRate')) return { data: [{ fundingTime: 1790956800000, fundingRate: '0.00001214', markPrice: '85297.50000000' }] }
      if (url.endsWith('/markPriceKlines')) return { data: [[1790967420000, '84140.3', '84253.3', '84137.7', '84207.8', '0', 1790967479999, '0', 60, '0', '0', '0']] }
      throw new Error(`beklenmeyen uç ${url}`)
    })
    const k = binancePerpKaynagi()
    expect(await k.sonIslem('BTCUSDT')).toEqual({ fiyat: 84224.2, zamanMs: 1790967498342, kimlik: 3473920107 })
    expect(await k.mark('BTCUSDT')).toEqual({ fiyat: 84211.9, zamanMs: 1790967497000, sonrakiFundingMs: 1790985600000 })
    expect(await k.fundingKayitlari('BTCUSDT', 1790956800000, 1790967497000)).toEqual([{ kayitMs: 1790956800000, anMs: 1790956800000, oran: 0.00001214, markPrice: 85297.5 }])
    expect(await k.markMumlari.getir('BTCUSDT', '1m', 1790967420000, 1)).toEqual([{ openTime: 1790967420000, open: 84140.3, high: 84253.3, low: 84137.7, close: 84207.8, volume: 0, closeTime: 1790967479999 }])
    const urller = get.mock.calls.map((c) => [c[0], (c[1] as { params?: Record<string, unknown>; headers?: Record<string, string> })?.params])
    expect(urller).toEqual([
      [`${PERP_REST}/aggTrades`, { symbol: 'BTCUSDT', limit: 1 }],
      [`${PERP_REST}/premiumIndex`, { symbol: 'BTCUSDT' }],
      [`${PERP_REST}/fundingRate`, { symbol: 'BTCUSDT', startTime: 1790956800000, endTime: 1790967497000, limit: 1000 }],
      [`${PERP_REST}/markPriceKlines`, { symbol: 'BTCUSDT', interval: '1m', startTime: 1790967420000, limit: 1 }],
    ])
    expect(PERP_REST).toBe('https://fapi.binance.com/fapi/v1')
    for (const c of get.mock.calls) expect(JSON.stringify((c[1] as { headers?: unknown })?.headers ?? {})).not.toMatch(/X-MBX-APIKEY|signature/i)
  })

  it('ağ hatası / bozuk gövde → null (uydurma yok); funding satırı biçimi ve nominal an', async () => {
    jest.spyOn(axios, 'get').mockRejectedValue(new Error('ECONNRESET'))
    const k = binancePerpKaynagi()
    expect(await k.sonIslem('BTCUSDT')).toBeNull()
    expect(await k.mark('BTCUSDT')).toBeNull()
    expect(await k.fundingKayitlari('BTCUSDT', 0, 1)).toBeNull()
    jest.restoreAllMocks()
    jest.spyOn(axios, 'get').mockResolvedValue({ data: [{ fundingTime: 'x', fundingRate: '0.1', markPrice: '1' }] })
    expect(await binancePerpKaynagi().fundingKayitlari('BTCUSDT', 0, 1)).toBeNull()
    expect(fundingSatiri({ fundingTime: 1790870400003, fundingRate: '0.00006980', markPrice: '84126.41078986' })).toEqual({ kayitMs: 1790870400003, anMs: 1790870400000, oran: 0.0000698, markPrice: 84126.41078986 })
    expect(fundingSatiri({ fundingTime: 1, fundingRate: '0.1', markPrice: '0' })).toBeNull()
    expect(nominalAn(1790841600005)).toBe(1790841600000)
    // gerçek kayıtlar: +0…+5 ms (ölçüm)
    for (const f of KAYIT) expect(f.kayitMs - f.anMs).toBeLessThanOrEqual(5)
  })
})

// ─── G · perpGirdisi ────────────────────────────────────────────────────────

describe('G · perpGirdisi: mark mumları + funding olayı sırası (gerçek kayıt)', () => {
  const kapandigi = (acilisMs: number) => acilisMs + DK + 5_000 // sonHazir: sınır + 5 sn

  it('funding anı gelmedi: yalnız kapanmış mark mumları (anın öncesine dek); kayıt sorulmaz', async () => {
    const k = sahte()
    const bas = F.anMs - 30 * DK
    const g = await perpGirdisi(k, 'BTCUSDT', bas, F.anMs, kapandigi(F.anMs - 10 * DK))
    expect(g.girdi.map((x) => x.openTime)).toEqual(Array.from({ length: 21 }, (_, i) => bas + i * DK))
    expect([g.eksikMs, g.fundingBekliyorMs]).toEqual([null, null])
    expect(k.cagri.some((c) => c.startsWith('funding'))).toBe(false)
  })

  it('anı biten mum işlenince funding olayı (an − 1 ms), sonra anın ötesindeki mumlar; sonraki an = sonraki kayıt / canlı nextFundingTime', async () => {
    const k = sahte()
    const bas = F.anMs - 3 * DK
    const g = await perpGirdisi(k, 'BTCUSDT', bas, F.anMs, kapandigi(F.anMs + 4 * DK))
    const sira = g.girdi.map((x) => (fundingOlayiMi(x) ? `F@${x.openTime - F.anMs}` : x.openTime - F.anMs))
    expect(sira).toEqual([-3 * DK, -2 * DK, -DK, 'F@-1', 0, DK, 2 * DK, 3 * DK, 4 * DK])
    const o = g.girdi.find(fundingOlayiMi)!
    const kayit = KAYIT.find((x) => x.anMs === F.anMs)!
    const sonraki = V.funding.find((x) => x.anMs === F.anMs)!.sonrakiAnMs
    expect(o).toEqual(fundingOlayi(kayit, sonraki > kapandigi(F.anMs + 4 * DK) ? F.anMs + 8 * 3_600_000 : sonraki))
    expect([o.kaynak, o.anMs, o.kayitMs, o.oran, o.markPrice]).toEqual([`funding:${kayit.kayitMs}`, F.anMs, kayit.kayitMs, kayit.oran, kayit.markPrice])
    expect([g.eksikMs, g.fundingBekliyorMs]).toEqual([null, null])
  })

  it('anı biten mum henüz hazır değil (an + 5 sn öncesi): olay VERİLMEZ, kayıt sorulmaz (sıra bozulmaz)', async () => {
    const k = sahte()
    const g = await perpGirdisi(k, 'BTCUSDT', F.anMs - 3 * DK, F.anMs, F.anMs + 2_000)
    expect(g.girdi.every((x) => !fundingOlayiMi(x))).toBe(true)
    expect(g.girdi[g.girdi.length - 1]!.openTime).toBe(F.anMs - 2 * DK)
    expect([g.eksikMs, g.fundingBekliyorMs]).toEqual([null, null])
    expect(k.cagri.some((c) => c.startsWith('funding'))).toBe(false)
  })

  it('kayıt henüz yayımlanmadı → fundingBekliyorMs (deneme); aralık değişti (sonrası var, anda yok) → eksik; ağ hatası → eksik; son kayıtta mark yok → eksik', async () => {
    const t = kapandigi(F.anMs + 2 * DK)
    const bekle = await perpGirdisi(sahte({ kayit: [] }), 'BTCUSDT', F.anMs - DK, F.anMs, t)
    expect([bekle.fundingBekliyorMs, bekle.eksikMs, bekle.girdi.length]).toEqual([F.anMs, null, 1])
    const kaymis = await perpGirdisi(sahte({ kayit: [{ ...KAYIT.find((x) => x.anMs === F.anMs)!, kayitMs: F.anMs + 4 * 3_600_000, anMs: F.anMs + 4 * 3_600_000 }] }), 'BTCUSDT', F.anMs - DK, F.anMs, F.anMs + 5 * 3_600_000)
    expect([kaymis.eksikMs, kaymis.fundingBekliyorMs]).toEqual([F.anMs, null])
    const ag = await perpGirdisi(sahte({ kayit: null }), 'BTCUSDT', F.anMs - DK, F.anMs, t)
    expect([ag.eksikMs, ag.fundingBekliyorMs]).toEqual([F.anMs, null])
    const markYok = await perpGirdisi(sahte({ kayit: [KAYIT.find((x) => x.anMs === F.anMs)!], mark: null }), 'BTCUSDT', F.anMs - DK, F.anMs, t)
    expect([markYok.eksikMs, markYok.girdi.some(fundingOlayiMi)]).toEqual([F.anMs, false])
    const mumYok = await perpGirdisi(sahte({ mumlar: null }), 'BTCUSDT', F.anMs - 10 * DK, F.anMs, t)
    expect([mumYok.eksikMs, mumYok.girdi.length]).toEqual([F.anMs - 10 * DK, 0])
  })
})

// ─── M · markAraligi ────────────────────────────────────────────────────────

describe('M · markAraligi (karar anının işlenmemiş dakikaları)', () => {
  it('basMs → şimdi (≤ 3 dakika) uçlar; daha uzun aralık / kaynak yok / ilk dakika eksik → null', async () => {
    const t = M1[100]!.openTime
    const a = await markAraligi(sahte(), 'BTCUSDT', t, t + DK + 2_000)
    expect(a).toEqual({ basMs: t, high: Math.max(M1[100]!.high, M1[101]!.high), low: Math.min(M1[100]!.low, M1[101]!.low), mumlar: [t, t + DK] })
    expect(await markAraligi(sahte(), 'BTCUSDT', t, t + 4 * DK)).toBeNull()
    expect(await markAraligi(sahte({ mumlar: null }), 'BTCUSDT', t, t + 1_000)).toBeNull()
    // S-P08 mark: kapanmış dakika eksik → null (veri yok, 409 MARK_MUMU_YOK)
    expect(await markAraligi(sahte({ mumlar: M1.filter((m) => m.openTime !== t) }), 'BTCUSDT', t, t + DK + 2_000)).toBeNull()
    expect(await markAraligi(sahte({ mumlar: M1.filter((m) => m.openTime !== t + DK) }), 'BTCUSDT', t, t + 2 * DK + 2_000)).toBeNull() // ortadaki kapanmış dakika
  })

  it('S-P08 mark: açık dakikanın mumu borsada henüz yok (dakika başı ~10–16 sn, ölçüldü) → aralık kapanmışlardan; hiç kapanmış yoksa boş aralık (tetik canlı mark)', async () => {
    const t = M1[100]!.openTime
    const acikYok = (acikMs: number) => sahte({ mumlar: M1.filter((m) => m.openTime !== acikMs) })
    // basMs = şimdiki dakika, mumu yok → boş aralık (null değil): kalıp yalnız canlı mark'ı ölçer
    expect(await markAraligi(acikYok(t), 'BTCUSDT', t, t + 5_000)).toEqual({ basMs: t, high: -Infinity, low: Infinity, mumlar: [] })
    // bir kapanmış + açık dakika yok → yalnız kapanmış
    expect(await markAraligi(acikYok(t + DK), 'BTCUSDT', t, t + DK + 5_000)).toEqual({ basMs: t, high: M1[100]!.high, low: M1[100]!.low, mumlar: [t] })
    // iki kapanmış + açık yok
    expect(await markAraligi(acikYok(t + 2 * DK), 'BTCUSDT', t, t + 2 * DK + 5_000)).toEqual({
      basMs: t, high: Math.max(M1[100]!.high, M1[101]!.high), low: Math.min(M1[100]!.low, M1[101]!.low), mumlar: [t, t + DK],
    })
    // açık dakikanın mumu VARSA katılır (eski davranış)
    expect((await markAraligi(sahte(), 'BTCUSDT', t, t + 5_000))!.mumlar).toEqual([t])
    // kaynak açık dakikanın ötesini verse de (saat ileri) şimdiden sonrası katılmaz
    expect((await markAraligi(sahte(), 'BTCUSDT', t, t + DK + 5_000))!.mumlar).toEqual([t, t + DK])
  })
})

// ─── H · MumHatti P08 yolu ─────────────────────────────────────────────────

describe('H · MumHatti: P08 turu perp yolundan; kayıt yoksa deneme → VOID', () => {
  const spot: MumKaynagi = { getir: async () => { throw new Error('P08 spot mum kaynağına SORULMAZ') } }
  function servis(tur: HatTuru) {
    const verilen: Mum[][] = []
    const voidler: Array<{ neden: string; ayrinti: Record<string, unknown> }> = []
    const s: HatServisi = {
      acikTurlar: async () => (voidler.length ? [] : [tur]),
      mumlariIsle: async (_id, m) => {
        verilen.push([...m])
        const son = m[m.length - 1]!
        tur.siradakiMumMs = fundingOlayiMi(son) ? son.anMs : son.openTime + DK
        if (m.some(fundingOlayiMi)) tur.olayMs = m.find(fundingOlayiMi)!.sonrakiFundingMs
      },
      voidEt: async (_id, neden, ayrinti) => void voidler.push({ neden, ayrinti }),
    }
    return { s, verilen, voidler }
  }

  it('mumlar + funding olayı tura gider (spot kaynağa istek yok)', async () => {
    const tur: HatTuru = { id: 't1', sembol: 'BTCUSDT', aralik: '1m', siradakiMumMs: F.anMs - 3 * DK, olayMs: F.anMs, piyasa: 'usdm-perp' }
    const { s, verilen, voidler } = servis(tur)
    const hat = new MumHatti(s, spot, { perp: perpHatKaynagi(sahte()) })
    const r = await hat.tikle(new Date(F.anMs + 2 * DK + 6_000))
    expect([r.islenen, r.voidEdilen, voidler.length]).toEqual([1, 0, 0])
    expect(verilen[0]!.filter(fundingOlayiMi)).toHaveLength(1)
    expect(verilen[0]!.map((x) => x.openTime)).toEqual([F.anMs - 3 * DK, F.anMs - 2 * DK, F.anMs - DK, F.anMs - 1, F.anMs, F.anMs + DK])
  })

  it('funding kaydı yayımlanmazsa GERI_DOLUM_DENEME deneme (aralık arayla), sonra VOID "veri yok"; perp kaynağı yoksa VOID yok', async () => {
    const tur: HatTuru = { id: 't2', sembol: 'BTCUSDT', aralik: '1m', siradakiMumMs: F.anMs - DK, olayMs: F.anMs, piyasa: 'usdm-perp' }
    const { s, voidler } = servis(tur)
    const hat = new MumHatti(s, spot, { perp: perpHatKaynagi(sahte({ kayit: [] })) })
    let t = F.anMs + 6_000
    for (let i = 0; i < GERI_DOLUM_DENEME; i++) {
      await hat.tikle(new Date(t))
      t += DK
    }
    expect(voidler).toHaveLength(1)
    expect(voidler[0]!.neden).toBe(VOID_NEDENI)
    expect(voidler[0]!.ayrinti).toMatchObject({ eksikMumMs: F.anMs, kaynak: 'fundingRate', deneme: GERI_DOLUM_DENEME })
    const t3: HatTuru = { id: 't3', sembol: 'BTCUSDT', aralik: '1m', siradakiMumMs: F.anMs - DK, olayMs: F.anMs, piyasa: 'usdm-perp' }
    const b = servis(t3)
    const yok = new MumHatti(b.s, spot, {})
    for (let i = 0; i < 4; i++) await yok.tikle(new Date(F.anMs + 6_000 + i * DK))
    expect(b.voidler).toHaveLength(0)
  })
})

// ─── K · kayıt bağı ─────────────────────────────────────────────────────────

describe('K · P08 kayıt bağı', () => {
  it('piyasa usdm-perp · karar öncesi mumlar · olay anı = sıradaki funding · görünür durum (çizgi, kaldıraç, funding defteri)', () => {
    const k = trainKalipKaydi().find((x) => x.id === 'tasfiye')!
    expect([k.piyasa, k.kararOncesiMumlar]).toEqual(['usdm-perp', true])
    expect(k.siradakiOlayMs!({}, { sonrakiFundingMs: 1790985600000 })).toBe(1790985600000)
    for (const id of ['tp-sl-tur', 'sinyal-seferi', 'cagri', 'bolge', 'zamana-yayma', 'likidite']) expect([id, trainKalipKaydi().find((x) => x.id === id)!.piyasa]).toEqual([id, undefined])
    const dv = {
      yon: 'long', giris: 84000, adet: 0.0594642857, buyukluk: 4995,
      tasfiye: 80000.5, kaldirac: 20, teminat: 249.75, markAcilis: 84000, uyarildi: false, enYakinAtr: 3.2, acilisKaynagi: 'perp-son-islem:9', kaldiracDegisimleri: [],
      fundingNetP1x: -35, fundingTeminattanP1x: 25, fundingSatirlari: [{ anMs: 1, kayitMs: 1, oran: 0.0001, markPrice: 1, tutarP1x: -35, teminattanP1x: 25, kaynak: 'funding:1' }], sonrakiFundingMs: 9,
      atr: 950, atrKesik: false,
    }
    const sabitler = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/train/dersler/p08.json'), 'utf8')).sabitler
    // S-P08 (a): canlı yoksa canlı alanlar null, iskelet aynı (ayrıntı `sk-train-p08-gorunur`)
    expect(k.gorunurDurum!(sabitler, { durumVerisi: dv } as never, null)).toMatchObject({
      tasfiyeFiyati: 80000.5, kaldirac: 20, teminatP1x: 24975, markAcilis: 84000, uyarildi: false, enYakinAtr: 3.2, ogrenildi: false,
      funding: { netP1x: -35, teminattanP1x: 25, satirlar: dv.fundingSatirlari, sonrakiMs: 9 },
      markFiyat: null, sonIslem: null, mesafe: null, bant: null, uyari: null, kzNetP1x: null, ucretP1x: null, tasfiyeBekliyor: null,
    })
  })
})

// ─── B · IP bütçesi (X26 · N4) ──────────────────────────────────────────────

describe('B · P08 okumaları ortak IP bütçesinde (X26 · DENETIM-INIS-SP15-M2 N4)', () => {
  afterEach(() => jest.restoreAllMocks())
  const AN = 1790967498342
  function butce() {
    const m = new Map<string, string>()
    return {
      m,
      redis: {
        get: async (k: string) => m.get(k) ?? null,
        set: async (k: string, v: string) => (m.set(k, v), 'OK'),
        incrBy: async (k: string, n: number) => {
          const v = Number(m.get(k) ?? 0) + n
          m.set(k, String(v))
          return v
        },
        decrBy: async (k: string, n: number) => {
          const v = Number(m.get(k) ?? 0) - n
          m.set(k, String(v))
          return v
        },
        pExpire: async () => true,
      } as never,
      saat: () => AN,
    }
  }
  const AGG = { data: [{ a: 3473920107, p: '84224.20', q: '0.010', T: 1790967498342 }], status: 200, headers: { 'x-mbx-used-weight-1m': '45' } }

  it('son işlem 20 ayırır, sayaç borsa başlığıyla düzelir; tavan − 19 → aggTrades GİDİLMEZ (null), ağırlık 1 mark geçer', async () => {
    const b = butce()
    const get = jest.spyOn(axios, 'get').mockImplementation(async (url: string) =>
      url.endsWith('/aggTrades') ? AGG : { data: { markPrice: '84211.9', time: AN, nextFundingTime: AN + 3_600_000 }, status: 200, headers: {} })
    const k = binancePerpKaynagi(b)
    expect(await k.sonIslem('BTCUSDT')).toEqual({ fiyat: 84224.2, zamanMs: 1790967498342, kimlik: 3473920107 })
    expect(b.m.get(fapiAgirlikAnahtari(AN))).toBe('45')
    b.m.set(fapiAgirlikAnahtari(AN), String(P08_FAPI_TAVANI - 19))
    expect(await k.sonIslem('BTCUSDT')).toBeNull()
    expect(get).toHaveBeenCalledTimes(1)
    expect(b.m.get(fapiAgirlikAnahtari(AN))).toBe(String(P08_FAPI_TAVANI - 19)) // geri alındı
    expect(await k.mark('BTCUSDT')).not.toBeNull()
    expect(b.m.get(fapiAgirlikAnahtari(AN))).toBe(String(P08_FAPI_TAVANI - 18))
  })

  it('429 Retry-After → bekleme yazılır; bekleme sürerken (P15 ya da mark-klines yazmış olsa da) P08 kaynağa gitmez', async () => {
    const b = butce()
    const get = jest.spyOn(axios, 'get').mockRejectedValueOnce(Object.assign(new Error('Request failed with status code 429'), { response: { status: 429, headers: { 'retry-after': '30' } } }))
    const k = binancePerpKaynagi(b)
    expect(await k.sonIslem('BTCUSDT')).toBeNull()
    expect(Number(b.m.get(FAPI_BEKLE_ANAHTARI))).toBe(AN + 30_000)
    expect([await k.sonIslem('BTCUSDT'), await k.mark('BTCUSDT'), await k.fundingKayitlari('BTCUSDT', AN - 1, AN)]).toEqual([null, null, null])
    expect(get).toHaveBeenCalledTimes(1)
    const b2 = butce()
    b2.m.set(FAPI_BEKLE_ANAHTARI, String(AN + 5_000)) // başka yolun (P15) yazdığı bekleme
    expect(await binancePerpKaynagi(b2).sonIslem('BTCUSDT')).toBeNull()
    expect(get).toHaveBeenCalledTimes(1)
  })
})

describe('B · mum uçları da ortak IP bütçesinde (X50 · DENETIM-INIS-X26 N4)', () => {
  afterEach(() => jest.restoreAllMocks())
  const AN = 1790967498342
  function butce() {
    const m = new Map<string, string>()
    return {
      m,
      redis: {
        get: async (k: string) => m.get(k) ?? null,
        set: async (k: string, v: string) => (m.set(k, v), 'OK'),
        incrBy: async (k: string, n: number) => (m.set(k, String(Number(m.get(k) ?? 0) + n)), Number(m.get(k))),
        decrBy: async (k: string, n: number) => (m.set(k, String(Number(m.get(k) ?? 0) - n)), Number(m.get(k))),
        pExpire: async () => true,
      } as never,
      saat: () => AN,
    }
  }
  const MUM = { status: 200, headers: {}, data: [[1790967420000, '84140.3', '84253.3', '84137.7', '84207.8', '0', 1790967479999, '0', 60, '0', '0', '0']] }

  it('markPriceKlines: limit kademesiyle ayırır (1 → 1 · 500 → 5); P08 tavanı doluysa GİDİLMEZ (null); P15 tavanı P08’i durdurmaz', async () => {
    const b = butce()
    const get = jest.spyOn(axios, 'get').mockResolvedValue(MUM as never)
    const k = binancePerpKaynagi(b)
    expect(await k.markMumlari.getir('BTCUSDT', '1m', 1790967420000, 1)).toHaveLength(1)
    await k.markMumlari.getir('BTCUSDT', '1m', 1790967420000, 500)
    expect(b.m.get(fapiAgirlikAnahtari(AN))).toBe('6')
    b.m.set(fapiAgirlikAnahtari(AN), '2100') // P15 tavanının (2000) üstü, P08'in (2300) altı
    expect(await k.markMumlari.getir('BTCUSDT', '1m', 1790967420000, 1)).not.toBeNull()
    expect(await perpIslemMumKaynagi(b).getir('BTCUSDT', '15m', 1790967420000, 1)).toBeNull() // P15 durur
    b.m.set(fapiAgirlikAnahtari(AN), String(P08_FAPI_TAVANI))
    const n = get.mock.calls.length
    expect(await k.markMumlari.getir('BTCUSDT', '1m', 1790967420000, 1)).toBeNull()
    expect(get.mock.calls.length).toBe(n)
  })

  it('429 Retry-After → bekleme yazılır; bekleme sürerken markPriceKlines ve P15 klines borsaya gitmez', async () => {
    const b = butce()
    const get = jest.spyOn(axios, 'get').mockRejectedValueOnce(Object.assign(new Error('Request failed with status code 429'), { response: { status: 429, headers: { 'retry-after': '20' } } }))
    expect(await perpIslemMumKaynagi(b).getir('ETHUSDT', '15m', 1790967420000, 1)).toBeNull()
    expect(Number(b.m.get(FAPI_BEKLE_ANAHTARI))).toBe(AN + 20_000)
    expect(await binancePerpKaynagi(b).markMumlari.getir('BTCUSDT', '1m', 1790967420000, 1)).toBeNull()
    expect(await perpIslemMumKaynagi(b).getir('ETHUSDT', '15m', 1790967420000, 1)).toBeNull()
    expect(get).toHaveBeenCalledTimes(1)
  })
})

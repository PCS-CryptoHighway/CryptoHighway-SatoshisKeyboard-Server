/**
 * X43 + X51 N1 — ortak spot IP ağırlık kapısı (`market/spot.butce.ts`), DB'siz.
 *
 *  A — ayırma: atomik INCRBY (eşzamanlı iki istekten yalnız sığan geçer) · tavanı geçen geri alınır · bekleme · Redis yok → açık.
 *  B — cevap: borsa başlığı FARKla eklenir (sayaç set ile ezilmez) · 429/418 → Retry-After (yoksa 60 sn).
 *  C — salt okuma kapısı (P16 X37 yeniden denemesi): bekleme · tavan sınırı (eşit geçer) · okunamazsa açık.
 *  D — okuyucular: spot `binanceMumKaynagi` (varsayılan train tavanı) · P18 `binanceFarkKaynagi` (P18 tavanı) · bekleme ve
 *      429 uyulur · iki host (data-api, api.binance.com) TEK sayaca yazar.
 *  E — tavan sırası: P16 < P18 < train < IP sınırı.
 *  F — X52: derinlik · hacim24 · aggTrades ortak sayaca ayırır ve 429/418'i ortak beklemeye yazar; kapı bekleme süresi;
 *      worker `p16Mumlar` / `p16BekleMs` bağlantısı (P16 tavanı).
 */
import axios from 'axios'

import * as spot from '../../src/features/market/spot.butce'
import {
  P16_SPOT_TAVANI,
  P18_SPOT_TAVANI,
  SPOT_BEKLE_ANAHTARI,
  SPOT_IP_SINIRI,
  SPOT_KLINES_AGIRLIGI,
  SPOT_SAYAC_OMRU_MS,
  SPOT_TRAIN_TAVANI,
  spotAgirlikAnahtari,
  spotAyir,
  spotCevapYaz,
  spotKapiBekleMs,
  spotKapisiAcikMi,
} from '../../src/features/market/spot.butce'
import { AGIRLIK_TAVANI_DK, DERINLIK_AGIRLIGI, DERINLIK_SPOT_TAVANI, derinlikAl, derinlikHizDurumunuSifirla, derinlikSpotRedisiniAyarla } from '../../src/features/sk-train/derinlik'
import { HACIM24_AGIRLIGI, HACIM24_SPOT_TAVANI, hacim24Al, hacim24HizDurumunuSifirla, hacim24SpotRedisiniAyarla } from '../../src/features/sk-train/hacim24'
import { AGG_TRADES_AGIRLIGI, axiosAggIstegi, binanceFarkKaynagi, binanceIslemKaydi, binanceMumKaynagi, type MumButcesi } from '../../src/features/sk-train/mum.service'
import { varsayilanP16Okuyuculari } from '../../src/features/sk-train/p16.okuma'
import { varsayilanIsler } from '../../src/workers/sk-train.worker'

const T = 1_793_836_800_000 + 12_345
const IV = 15 * 60_000

function sahteRedis() {
  const depo = new Map<string, string>()
  const omur: Record<string, number> = {}
  const cagri: string[] = []
  const art = async (k: string, n: number) => {
    const v = Number(depo.get(k) ?? 0) + n
    depo.set(k, String(v))
    return v
  }
  const r = {
    get: async (k: string) => depo.get(k) ?? null,
    set: async (k: string, v: string) => (cagri.push(`set ${k}`), depo.set(k, v), 'OK'),
    incrBy: async (k: string, n: number) => (cagri.push(`incrBy ${k} ${n}`), art(k, n)),
    decrBy: async (k: string, n: number) => (cagri.push(`decrBy ${k} ${n}`), art(k, -n)),
    pExpire: async (k: string, ms: number) => ((omur[k] = ms), true),
  }
  return { r: r as never as spot.SpotRedisi, depo, omur, cagri }
}
const butce = (r: spot.SpotRedisi, tavan: number, ne = 'test'): MumButcesi => ({ redis: r as never, saat: () => T, tavan, ne, kapi: 'spot' })
const satir = (t: number) => [t, '1', '2', '0.5', '1.5', '10', t + IV - 1, '15', 3, '5', '7', '0']

afterEach(() => jest.restoreAllMocks())

describe('A · ayırma', () => {
  it('tavan altında: INCRBY ağırlık + ömür; tavanı geçen → DECRBY geri alma, `butce`, bekle = dakika sonu', async () => {
    const s = sahteRedis()
    expect(await spotAyir(s.r, T, 2, 10, 't')).toEqual({ tamam: true })
    expect([s.depo.get(spotAgirlikAnahtari(T)), s.omur[spotAgirlikAnahtari(T)]]).toEqual(['2', SPOT_SAYAC_OMRU_MS])
    s.depo.set(spotAgirlikAnahtari(T), '9')
    const r = await spotAyir(s.r, T, 2, 10, 't')
    expect(r).toEqual({ tamam: false, neden: 'butce', bekleMs: 60_000 - (T % 60_000) })
    expect(s.depo.get(spotAgirlikAnahtari(T))).toBe('9')
    s.depo.set(spotAgirlikAnahtari(T), '8')
    expect(await spotAyir(s.r, T, 2, 10, 't')).toEqual({ tamam: true }) // eşit = sığar
  })
  it('eşzamanlı iki ayırmadan yalnız tavana sığan geçer (atomik; get+set yarışı yok)', async () => {
    const s = sahteRedis()
    s.depo.set(spotAgirlikAnahtari(T), '7')
    const [a, b] = await Promise.all([spotAyir(s.r, T, 2, 10, 'a'), spotAyir(s.r, T, 2, 10, 'b')])
    expect([a.tamam, b.tamam].filter(Boolean)).toHaveLength(1)
    expect(s.depo.get(spotAgirlikAnahtari(T))).toBe('9')
    expect(s.cagri.filter((c) => c.startsWith('set '))).toEqual([])
  })
  it('bekleme sürerken ayırma yok; bitince açılır; Redis atarsa açık (yumuşak bağımlılık)', async () => {
    const s = sahteRedis()
    s.depo.set(SPOT_BEKLE_ANAHTARI, String(T + 5_000))
    expect(await spotAyir(s.r, T, 2, 10, 't')).toEqual({ tamam: false, neden: 'bekleme', bekleMs: 5_000 })
    expect(s.cagri).toEqual([])
    expect((await spotAyir(s.r, T + 5_000, 2, 10, 't')).tamam).toBe(true)
    const bozuk = { get: async () => { throw new Error('down') } } as never as spot.SpotRedisi
    expect(await spotAyir(bozuk, T, 2, 10, 't')).toEqual({ tamam: true })
  })
})

describe('B · cevap', () => {
  it('borsa başlığı sayaçtan büyükse FARK eklenir; küçükse dokunulmaz; sayaç hiç set edilmez', async () => {
    const s = sahteRedis()
    s.depo.set(spotAgirlikAnahtari(T), '4')
    expect(await spotCevapYaz(s.r, T, { status: 200, headers: { 'x-mbx-used-weight-1m': '41' } }, 't')).toBeNull()
    expect(s.depo.get(spotAgirlikAnahtari(T))).toBe('41')
    expect(s.cagri).toEqual([`incrBy ${spotAgirlikAnahtari(T)} 37`])
    await spotCevapYaz(s.r, T, { status: 200, headers: { 'x-mbx-used-weight-1m': '30' } }, 't')
    expect(s.depo.get(spotAgirlikAnahtari(T))).toBe('41')
  })
  it('429 → Retry-After sn; 418 başlıksız → 60 sn; bekleme anahtarı yazılır', async () => {
    const s = sahteRedis()
    expect(await spotCevapYaz(s.r, T, { status: 429, headers: { 'retry-after': '12' } }, 't')).toBe(12)
    expect(Number(s.depo.get(SPOT_BEKLE_ANAHTARI))).toBe(T + 12_000)
    expect(await spotCevapYaz(s.r, T, { status: 418, headers: {} }, 't')).toBe(60)
    expect(Number(s.depo.get(SPOT_BEKLE_ANAHTARI))).toBe(T + 60_000)
  })
})

describe('C · salt okuma kapısı', () => {
  it('bekleme → kapalı; sayaç + ağırlık > tavan → kapalı, = tavan → açık; okunamazsa açık; ayırmaz', async () => {
    const s = sahteRedis()
    expect(await spotKapisiAcikMi(s.r, T, 2, 10)).toBe(true)
    s.depo.set(spotAgirlikAnahtari(T), '8')
    expect(await spotKapisiAcikMi(s.r, T, 2, 10)).toBe(true)
    s.depo.set(spotAgirlikAnahtari(T), '9')
    expect(await spotKapisiAcikMi(s.r, T, 2, 10)).toBe(false)
    s.depo.set(spotAgirlikAnahtari(T), '0')
    s.depo.set(SPOT_BEKLE_ANAHTARI, String(T + 1))
    expect(await spotKapisiAcikMi(s.r, T, 2, 10)).toBe(false)
    expect(s.cagri.filter((c) => !c.startsWith('set '))).toEqual([])
    expect(await spotKapisiAcikMi({ get: async () => { throw new Error('down') } } as never, T, 2, 10)).toBe(true)
  })
})

describe('D · okuyucular', () => {
  it('spot `binanceMumKaynagi`: ayırır (2), başlık düzeltir; bekleme ve tavanda kaynağa gidilmez; 429 (axios hatası) → Retry-After', async () => {
    const s = sahteRedis()
    const get = jest.spyOn(axios, 'get').mockResolvedValue({ status: 200, headers: { 'x-mbx-used-weight-1m': '15' }, data: [satir(T - (T % IV) - IV)] })
    const k = binanceMumKaynagi(undefined, butce(s.r, 100))
    expect(await k.getir('BTCUSDT', '15m', 0, 1)).toHaveLength(1)
    expect(s.cagri.slice(0, 1)).toEqual([`incrBy ${spotAgirlikAnahtari(T)} ${SPOT_KLINES_AGIRLIGI}`])
    expect(s.depo.get(spotAgirlikAnahtari(T))).toBe('15')
    s.depo.set(spotAgirlikAnahtari(T), '99')
    expect(await k.getir('BTCUSDT', '15m', 0, 1)).toBeNull()
    expect(get).toHaveBeenCalledTimes(1)
    s.depo.set(spotAgirlikAnahtari(T), '0')
    get.mockRejectedValueOnce(Object.assign(new Error('429'), { response: { status: 429, headers: { 'retry-after': '20' } } }))
    expect(await k.getir('BTCUSDT', '15m', 0, 1)).toBeNull()
    expect(Number(s.depo.get(SPOT_BEKLE_ANAHTARI))).toBe(T + 20_000)
    expect(await k.getir('BTCUSDT', '15m', 0, 1)).toBeNull()
    expect(get).toHaveBeenCalledTimes(2)
  })
  it('P18 `binanceFarkKaynagi`: aynı kapı (bekleme · tavan · 429 Retry-After · başlık)', async () => {
    const s = sahteRedis()
    const get = jest.spyOn(axios, 'get').mockResolvedValue({ status: 200, headers: { 'x-mbx-used-weight-1m': '6' }, data: [satir(0)] })
    const k = binanceFarkKaynagi(undefined, butce(s.r, 100))
    expect(await k.getir('BTCUSDT', '15m', 0, 1)).toHaveLength(1)
    expect(s.depo.get(spotAgirlikAnahtari(T))).toBe('6')
    s.depo.set(SPOT_BEKLE_ANAHTARI, String(T + 1))
    expect(await k.getir('BTCUSDT', '15m', 0, 1)).toBeNull()
    s.depo.delete(SPOT_BEKLE_ANAHTARI)
    s.depo.set(spotAgirlikAnahtari(T), '99')
    expect(await k.getir('BTCUSDT', '15m', 0, 1)).toBeNull()
    expect(get).toHaveBeenCalledTimes(1)
    s.depo.set(spotAgirlikAnahtari(T), '0')
    get.mockRejectedValueOnce(Object.assign(new Error('418'), { response: { status: 418, headers: {} } }))
    expect(await k.getir('BTCUSDT', '15m', 0, 1)).toBeNull()
    expect(Number(s.depo.get(SPOT_BEKLE_ANAHTARI))).toBe(T + 60_000)
  })
  it('varsayılanlar: spot mum kaynağı train tavanıyla, fark kaynağı P18 tavanıyla, P16 API okuyucusu P16 tavanıyla ayırır', async () => {
    const ayir = jest.spyOn(spot, 'spotAyir').mockResolvedValue({ tamam: false, neden: 'butce', bekleMs: 1 })
    const get = jest.spyOn(axios, 'get')
    expect(await binanceMumKaynagi().getir('BTCUSDT', '15m', 0, 1)).toBeNull()
    expect(await binanceFarkKaynagi().getir('BTCUSDT', '15m', 0, 1)).toBeNull()
    const s = sahteRedis()
    expect(await varsayilanP16Okuyuculari({ redis: s.r, saat: () => T, getir: async () => ({ status: 200, headers: {}, data: [] }) }).mumlar('BTCUSDT', '15m', 0, 1)).toBeNull()
    expect(ayir.mock.calls.map((c) => [c[2], c[3], c[4]])).toEqual([[2, SPOT_TRAIN_TAVANI, 'train-klines'], [2, P18_SPOT_TAVANI, 'p18-fark'], [2, P16_SPOT_TAVANI, 'p16-api']])
    expect(get).not.toHaveBeenCalled()
  })
  it('iki host TEK sayaç: data-api (mum kaynağı) + api.binance.com (P16 API okuyucusu) aynı dakika anahtarına yazar', async () => {
    const s = sahteRedis()
    jest.spyOn(axios, 'get').mockResolvedValue({ status: 200, headers: {}, data: [satir(T - (T % IV) - IV)] })
    await binanceMumKaynagi('https://data-api.binance.vision/api/v3/klines', butce(s.r, SPOT_TRAIN_TAVANI)).getir('BTCUSDT', '15m', 0, 1)
    const urller: string[] = []
    await varsayilanP16Okuyuculari({ redis: s.r, saat: () => T, getir: async (u) => (urller.push(u), { status: 200, headers: {}, data: [] }) }).mumlar('BTCUSDT', '15m', 0, 1)
    expect(urller).toEqual(['https://api.binance.com/api/v3/klines'])
    expect([...s.depo.keys()]).toEqual([spotAgirlikAnahtari(T)])
    expect(s.depo.get(spotAgirlikAnahtari(T))).toBe(String(2 * SPOT_KLINES_AGIRLIGI))
  })
})

describe('E · tavan sırası', () => {
  it('P16 < P18 < train < IP sınırı (= derinlik tavanı, ölçülmüş 6000/dk)', () => {
    expect(P16_SPOT_TAVANI < P18_SPOT_TAVANI && P18_SPOT_TAVANI < SPOT_TRAIN_TAVANI && SPOT_TRAIN_TAVANI < SPOT_IP_SINIRI).toBe(true)
    expect([SPOT_IP_SINIRI, AGIRLIK_TAVANI_DK]).toEqual([6000, 6000])
  })
})

describe('F · X52 — kapsam dışı kalan spot okuyucular ortak kapıda; P16 bekleme süresi; worker bağlantısı', () => {
  const HAM_DEFTER = { lastUpdateId: 1, bids: [['100.0', '1.0']], asks: [['100.1', '1.0']] }
  const T24 = { symbol: 'ATOMUSDT', priceChange: '-0.046', priceChangePercent: '-3.036', quoteVolume: '1801439.65670000', lastPrice: '1.469' }
  afterEach(() => {
    derinlikSpotRedisiniAyarla()
    hacim24SpotRedisiniAyarla()
    derinlikHizDurumunuSifirla()
    hacim24HizDurumunuSifirla()
  })

  it('kapı bekleme süresi: bekleme → kalan; sayaç dolu → dakika sonu; açık → 0; okunamazsa 0', async () => {
    const s = sahteRedis()
    expect(await spotKapiBekleMs(s.r, T, 2, 10)).toBe(0)
    s.depo.set(spotAgirlikAnahtari(T), '9')
    expect(await spotKapiBekleMs(s.r, T, 2, 10)).toBe(60_000 - (T % 60_000))
    s.depo.set(SPOT_BEKLE_ANAHTARI, String(T + 4_321))
    expect(await spotKapiBekleMs(s.r, T, 2, 10)).toBe(4_321)
    expect(await spotKapiBekleMs({ get: async () => { throw new Error('down') } } as never, T, 2, 10)).toBe(0)
  })

  it('derinlik: limit ağırlığıyla ortak sayaçtan ayırır, başlığı yazar; ortak bekleme/tavan → istek yok (HIZ_SINIRI); 429 ve 418 ortak beklemeye', async () => {
    const s = sahteRedis()
    derinlikSpotRedisiniAyarla(s.r)
    const get = jest.spyOn(axios, 'get').mockResolvedValue({ status: 200, headers: { 'x-mbx-used-weight-1m': '77' }, data: HAM_DEFTER })
    expect((await derinlikAl('BTCUSDT', 500, { saat: () => T })).durum).toBe('VAR')
    expect(s.cagri[0]).toBe(`incrBy ${spotAgirlikAnahtari(T)} ${DERINLIK_AGIRLIGI[500]}`)
    expect(s.depo.get(spotAgirlikAnahtari(T))).toBe('77')
    s.depo.set(SPOT_BEKLE_ANAHTARI, String(T + 10_000))
    expect(await derinlikAl('BTCUSDT', 100, { saat: () => T, enErkenMs: T + 1 })).toEqual({ durum: 'OFFLINE', sebep: 'HIZ_SINIRI' })
    s.depo.delete(SPOT_BEKLE_ANAHTARI)
    s.depo.set(spotAgirlikAnahtari(T), String(DERINLIK_SPOT_TAVANI))
    expect(await derinlikAl('BTCUSDT', 100, { saat: () => T, enErkenMs: T + 1 })).toEqual({ durum: 'OFFLINE', sebep: 'HIZ_SINIRI' })
    expect(get).toHaveBeenCalledTimes(1)
    s.depo.set(spotAgirlikAnahtari(T), '0')
    get.mockResolvedValue({ status: 429, headers: { 'retry-after': '9' }, data: {} })
    expect(await derinlikAl('BTCUSDT', 100, { saat: () => T, enErkenMs: T + 1 })).toEqual({ durum: 'OFFLINE', sebep: 'HIZ_SINIRI' })
    expect(Number(s.depo.get(SPOT_BEKLE_ANAHTARI))).toBe(T + 9_000)
    derinlikHizDurumunuSifirla()
    s.depo.delete(SPOT_BEKLE_ANAHTARI)
    get.mockResolvedValue({ status: 418, headers: {}, data: {} })
    await derinlikAl('BTCUSDT', 100, { saat: () => T, enErkenMs: T + 1 })
    expect(Number(s.depo.get(SPOT_BEKLE_ANAHTARI))).toBe((Math.floor(T / 60_000) + 1) * 60_000) // başlıksız: derinlik kuralı dakika sonu
  })

  it('hacim24: ağırlık 2 ortak sayaçtan; ortak bekleme → istek yok; 429 → ortak bekleme', async () => {
    const s = sahteRedis()
    hacim24SpotRedisiniAyarla(s.r)
    const get = jest.spyOn(axios, 'get').mockResolvedValue({ status: 200, headers: {}, data: T24 })
    expect((await hacim24Al('ATOMUSDT', 1, { saat: () => T })).durum).toBe('VAR')
    expect([s.cagri[0], HACIM24_SPOT_TAVANI]).toEqual([`incrBy ${spotAgirlikAnahtari(T)} ${HACIM24_AGIRLIGI}`, SPOT_IP_SINIRI])
    s.depo.set(SPOT_BEKLE_ANAHTARI, String(T + 1))
    expect(await hacim24Al('ATOMUSDT', 1, { saat: () => T })).toEqual({ durum: 'OFFLINE', sebep: 'HIZ_SINIRI' })
    expect(get).toHaveBeenCalledTimes(1)
    s.depo.delete(SPOT_BEKLE_ANAHTARI)
    get.mockResolvedValue({ status: 429, headers: { 'retry-after': '3' }, data: {} })
    expect(await hacim24Al('ATOMUSDT', 1, { saat: () => T })).toEqual({ durum: 'OFFLINE', sebep: 'HIZ_SINIRI' })
    expect(Number(s.depo.get(SPOT_BEKLE_ANAHTARI))).toBe(T + 3_000)
  })

  it('aggTrades: sayfa başına ağırlık 4 ayırır; ayrılamazsa istek yok → işlem kaydı null; 429 (axios hatası) → ortak bekleme; varsayılan train tavanı', async () => {
    const s = sahteRedis()
    const get = jest.spyOn(axios, 'get').mockResolvedValue({ status: 200, headers: { 'x-mbx-used-weight-1m': '12' }, data: [] })
    const istek = axiosAggIstegi(undefined, butce(s.r, 100, 'aggTrades'))
    expect(await istek({ symbol: 'BTCUSDT' })).toEqual([])
    expect([s.cagri[0], s.depo.get(spotAgirlikAnahtari(T))]).toEqual([`incrBy ${spotAgirlikAnahtari(T)} ${AGG_TRADES_AGIRLIGI}`, '12'])
    s.depo.set(spotAgirlikAnahtari(T), '99')
    expect(await binanceIslemKaydi(istek).getir('BTCUSDT', 0, 1_000, 5)).toBeNull()
    expect(get).toHaveBeenCalledTimes(1)
    s.depo.set(spotAgirlikAnahtari(T), '0')
    get.mockRejectedValueOnce(Object.assign(new Error('429'), { response: { status: 429, headers: { 'retry-after': '11' } } }))
    await expect(istek({ symbol: 'BTCUSDT' })).rejects.toThrow('429')
    expect(Number(s.depo.get(SPOT_BEKLE_ANAHTARI))).toBe(T + 11_000)
    const ayir = jest.spyOn(spot, 'spotAyir').mockResolvedValue({ tamam: false, neden: 'bekleme', bekleMs: 1 })
    await expect(axiosAggIstegi()({ symbol: 'BTCUSDT' })).rejects.toThrow('spot budget')
    expect(ayir.mock.calls[0]!.slice(2)).toEqual([AGG_TRADES_AGIRLIGI, SPOT_TRAIN_TAVANI, 'aggTrades'])
  })

  it('worker: P16 işi `p16Mumlar` (P16 tavanı, ne p16-klines) ve `p16BekleMs` (P16 tavanı) ile kurulur', async () => {
    const o = (varsayilanIsler() as unknown as { o: { p16Mumlar?: { getir: Function }; p16BekleMs?: (t: number) => Promise<number>; p16Butce?: Function } }).o
    expect([typeof o.p16Mumlar?.getir, typeof o.p16BekleMs, typeof o.p16Butce]).toEqual(['function', 'function', 'function'])
    const ayir = jest.spyOn(spot, 'spotAyir').mockResolvedValue({ tamam: false, neden: 'butce', bekleMs: 1 })
    const get = jest.spyOn(axios, 'get')
    expect(await o.p16Mumlar!.getir('BTCUSDT', '15m', 0, 101)).toBeNull()
    expect(ayir.mock.calls[0]!.slice(2)).toEqual([SPOT_KLINES_AGIRLIGI, P16_SPOT_TAVANI, 'p16-klines'])
    expect(get).not.toHaveBeenCalled()
    const bekle = jest.spyOn(spot, 'spotKapiBekleMs').mockResolvedValue(1234)
    expect(await o.p16BekleMs!(T)).toBe(1234)
    expect(bekle.mock.calls[0]!.slice(1)).toEqual([T, SPOT_KLINES_AGIRLIGI, P16_SPOT_TAVANI])
  })
})

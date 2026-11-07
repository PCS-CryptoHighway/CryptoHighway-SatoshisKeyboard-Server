/**
 * X43 + X51 N1 — ortak spot IP ağırlık kapısı (`market/spot.butce.ts`), DB'siz.
 *
 *  A — ayırma: atomik INCRBY (eşzamanlı iki istekten yalnız sığan geçer) · tavanı geçen geri alınır · bekleme · Redis yok → açık.
 *  B — cevap: borsa başlığı FARKla eklenir (sayaç set ile ezilmez) · 429/418 → Retry-After (yoksa 60 sn).
 *  C — salt okuma kapısı (P16 X37 yeniden denemesi): bekleme · tavan sınırı (eşit geçer) · okunamazsa açık.
 *  D — okuyucular: spot `binanceMumKaynagi` (varsayılan train tavanı) · P18 `binanceFarkKaynagi` (P18 tavanı) · bekleme ve
 *      429 uyulur · iki host (data-api, api.binance.com) TEK sayaca yazar.
 *  E — tavan sırası: P16 < P18 < train < IP sınırı.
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
  spotKapisiAcikMi,
} from '../../src/features/market/spot.butce'
import { AGIRLIK_TAVANI_DK } from '../../src/features/sk-train/derinlik'
import { binanceFarkKaynagi, binanceMumKaynagi, type MumButcesi } from '../../src/features/sk-train/mum.service'
import { varsayilanP16Okuyuculari } from '../../src/features/sk-train/p16.okuma'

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

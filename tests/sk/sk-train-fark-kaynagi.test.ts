/**
 * S-P18-2 · X51 N2 (DENETIM-INIS-SP18-M N2) — `binanceFarkKaynagi`'nın gerçek uç katmanı (axios taklidiyle, DB'siz, ağ yok).
 * Okuyucu testleri `FarkKaynagi` taklidiyle koşuyordu; gerçek uç ile taklit arasındaki ince katman (parametre adları, alan 9,
 * `every` → null birleşimi) burada sınanır. Bütçe kapısı (`spot.butce`) `sk-train-spot-butce` D'de; burada `butce: null`.
 */
import axios from 'axios'

import { KLINES_KAYNAK_URL } from '../../src/features/market/klines.service'
import { binanceFarkKaynagi } from '../../src/features/sk-train/mum.service'

const W = 1_793_836_800_000
const IV15 = 15 * 60_000
/** Gerçek Binance satır biçimi: fiyat/hacim dizgi, zaman ve işlem sayısı sayı, alan 11 `'0'`. */
const satir = (t: number, takerAlis = '41.93802000') => [t, '84012.01000000', '84150.00000000', '83990.50000000', '84100.10000000', '102.51234000', t + IV15 - 1, '8621345.12345678', 23456, takerAlis, '3527001.00000000', '0']

afterEach(() => jest.restoreAllMocks())

describe('N2 · binanceFarkKaynagi gerçek uç katmanı', () => {
  it('istek: KLINES_KAYNAK_URL · {symbol, interval, startTime, limit} · zaman aşımı + kimlik başlığı; cevap alan 9 dizgi olarak', async () => {
    const get = jest.spyOn(axios, 'get').mockResolvedValue({ status: 200, headers: {}, data: [satir(W), satir(W + IV15, '0.00000000')] })
    const r = await binanceFarkKaynagi(undefined, null).getir('ETHUSDT', '15m', W, 2)
    expect(get).toHaveBeenCalledTimes(1)
    const [url, ayar] = get.mock.calls[0]! as [string, { params: unknown; headers: Record<string, string>; timeout: number }]
    expect(url).toBe(KLINES_KAYNAK_URL)
    expect(ayar.params).toEqual({ symbol: 'ETHUSDT', interval: '15m', startTime: W, limit: 2 })
    expect([typeof ayar.timeout, ayar.timeout > 0, ayar.headers['User-Agent']]).toEqual(['number', true, 'CryptoHighway-Server/Train'])
    expect(r).toEqual([
      { acilisMs: W, o: '84012.01000000', h: '84150.00000000', l: '83990.50000000', c: '84100.10000000', hacim: '102.51234000', takerAlis: '41.93802000' },
      { acilisMs: W + IV15, o: '84012.01000000', h: '84150.00000000', l: '83990.50000000', c: '84100.10000000', hacim: '102.51234000', takerAlis: '0.00000000' },
    ])
  })

  it('tek bozuk satır bütün sonucu null yapar (`every`): alan 9 sayı · kapanış kayık · eksik alan; dizi olmayan gövde null; ağ hatası null', async () => {
    const bozuklar = [
      [satir(W), [...satir(W + IV15).slice(0, 9), 41.938, ...satir(W + IV15).slice(10)]], // alan 9 sayı (dizgi değil)
      [satir(W), [...satir(W + IV15).slice(0, 6), W + IV15, ...satir(W + IV15).slice(7)]], // kapanış ≠ açılış + IV − 1
      [satir(W), satir(W + IV15).slice(0, 9)], // alan 9 yok
    ]
    const get = jest.spyOn(axios, 'get')
    for (const data of bozuklar) {
      get.mockResolvedValueOnce({ status: 200, headers: {}, data })
      expect([data[1]!.length, await binanceFarkKaynagi(undefined, null).getir('BTCUSDT', '15m', W, 2)]).toEqual([data[1]!.length, null])
    }
    get.mockResolvedValueOnce({ status: 200, headers: {}, data: { code: -1121, msg: 'Invalid symbol.' } })
    expect(await binanceFarkKaynagi(undefined, null).getir('XXXUSDT', '15m', W, 1)).toBeNull()
    get.mockRejectedValueOnce(new Error('socket hang up'))
    expect(await binanceFarkKaynagi(undefined, null).getir('BTCUSDT', '15m', W, 1)).toBeNull()
    get.mockResolvedValueOnce({ status: 200, headers: {}, data: [] })
    expect(await binanceFarkKaynagi(undefined, null).getir('BTCUSDT', '15m', W, 1)).toEqual([]) // boş cevap null değil: okuyucu eksik pencereyi kendisi ayırır
  })
})

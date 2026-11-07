/**
 * TRAIN · S-P15-M2 — P15 perp okuma bütçesi (DENETIM-INIS-SP15-2 Ş2 · N3). Sahte Redis + sahte ağ (ağırlıklar gerçek ölçüm:
 * `ticker/price` sembolsüz 2 · `klines?limit=1` 1 · eski `aggTrades?limit=1` 20; IP sınırı 2400/dk).
 *
 *  F — fiyat: üç sembol TEK istek; 1 sn ortak bellek iki süreç (API + worker) arasında Redis'ten paylaşılır; aynı anda gelen
 *      istekler tek isteğe birleşir; `time` = son işlem zamanı; bozuk gövde → null.
 *  B — bütçe: sayaç + ağırlık > tavan → kaynağa gidilmez (null); 429/418 → `Retry-After` beklemesi yazılır, süresince gidilmez;
 *      borsa başlığı sayacı düzeltir.
 *  T — taker: 3 sn ortak bellek, bütçeli.
 *  Y — yük: 60 sn, sunucu işi her sn 3 sembol + iki oyuncu her sn bekleme (3 fiyat + 3 «bu mum» taker + açık çağrı rozeti) →
 *      dakikalık ağırlık ölçülür; hedef ≤ %10 (240), eski yol 3600.
 *  S — X26 (DENETIM-INIS-SP15-M2 N3): süreçler arası tek uçuş (`SET NX` kilidi; kilidi alamayan kaynağa gitmez, belleği
 *      bekler, gelmezse null) + atomik sayaç (`INCRBY` ayırma; aynı anda iki ayırmadan yalnız tavana sığan geçer).
 */
import { fapiAyir } from '../../src/features/market/fapi.butce';
import { FAPI_BEKLE_ANAHTARI, fapiAgirlikAnahtari } from '../../src/features/market/mark-klines.service';
import { canliAcilisMi } from '../../src/features/sk-train/kalip/tasfiye';
import {
  P15_FAPI_TAVANI,
  P15_FIYAT_ANAHTARI,
  P15_FIYAT_KILIDI,
  P15_KAYNAK_ONEKI,
  P15_KILIT_BEKLE_DENEME,
  PERP_FIYAT_URL,
  PERP_KLINES_URL,
  perpSonFiyatlari,
  perpSonIslemFiyati,
  perpTakerPayiBellekli,
  type P15PerpOrtami,
} from '../../src/features/sk-train/p15.perp';

const T0 = 1793998800000 // 15m sınırı
const IV = 15 * 60_000

class SahteRedis {
  m = new Map<string, { v: string; bitis: number | null }>()
  constructor(public saat: () => number) {}
  async get(k: string) {
    const x = this.m.get(k)
    if (!x) return null
    if (x.bitis !== null && this.saat() >= x.bitis) return (this.m.delete(k), null)
    return x.v
  }
  async set(k: string, v: string, o?: { PX?: number; NX?: boolean }) {
    // NX gerçek Redis'teki gibi atomik: kontrol ve yazma arasında await yok
    const x = this.m.get(k)
    if (o?.NX && x && (x.bitis === null || this.saat() < x.bitis)) return null
    this.m.set(k, { v, bitis: o?.PX ? this.saat() + o.PX : null })
    return 'OK'
  }
  async del(k: string) {
    return this.m.delete(k) ? 1 : 0
  }
  /** Gerçek Redis gibi atomik: okuma + yazma tek eşzamanlı adımda (araya await yok). */
  async incrBy(k: string, n: number) {
    const x = this.m.get(k)
    const canli = x && (x.bitis === null || this.saat() < x.bitis) ? x : null
    const v = Number(canli?.v ?? 0) + n
    this.m.set(k, { v: String(v), bitis: canli?.bitis ?? null })
    return v
  }
  async decrBy(k: string, n: number) {
    return this.incrBy(k, -n)
  }
  async pExpire(k: string, ms: number) {
    const x = this.m.get(k)
    if (!x) return false
    x.bitis = this.saat() + ms
    return true
  }
}

const FIYATLAR = [
  { symbol: 'BTCUSDT', price: '75871.20', time: 1793998886506 },
  { symbol: 'ETHUSDT', price: '2229.32', time: 1793998886395 },
  { symbol: 'SOLUSDT', price: '89.9300', time: 1793998886265 },
  { symbol: 'XRPUSDT', price: '0.5', time: 1793998886000 },
]
const kline = (ac: number) => [[ac, '1', '1', '1', '1', '200', ac + IV - 1, '0', 9, '50', '0', '0']]

function ortam(redis: SahteRedis, defter: string[], cevap: (url: string) => { status: number; headers?: Record<string, unknown>; data: unknown } = (url) => ({ status: 200, data: url === PERP_FIYAT_URL ? FIYATLAR : kline(T0) })): P15PerpOrtami {
  return {
    redis: redis as never,
    getir: async (url) => {
      defter.push(url === PERP_FIYAT_URL ? 'fiyat' : 'klines')
      const c = cevap(url)
      return { status: c.status, headers: c.headers ?? {}, data: c.data }
    },
  }
}

describe('F · fiyat: tek istek, 1 sn ortak bellek', () => {
  it('üç sembol tek istekte; `time` son işlem zamanı; 1 sn içinde ikinci süreç (aynı Redis) kaynağa gitmez; 1 sn sonra yeniden', async () => {
    let simdi = T0 + 10_000
    const r = new SahteRedis(() => simdi)
    const d: string[] = []
    const api = ortam(r, d), worker = ortam(r, d)
    expect(await perpSonIslemFiyati('BTCUSDT', simdi, worker)).toEqual({ fiyat: 75871.2, zamanMs: 1793998886506 })
    expect(await perpSonIslemFiyati('ETHUSDT', simdi, worker)).toEqual({ fiyat: 2229.32, zamanMs: 1793998886395 })
    simdi += 400
    expect(await perpSonIslemFiyati('SOLUSDT', simdi, api)).toEqual({ fiyat: 89.93, zamanMs: 1793998886265 })
    expect(d).toEqual(['fiyat'])
    simdi += 700
    await perpSonIslemFiyati('BTCUSDT', simdi, api)
    expect(d).toEqual(['fiyat', 'fiyat'])
  })

  it('ortak bellekteki okuma 1 sn’den eskiyse (başka süreç uzun TTL ile yazmış olsa da) kullanılmaz — yaş `alindiMs`ten ölçülür', async () => {
    const simdi = T0 + 10_000
    const r = new SahteRedis(() => simdi)
    const d: string[] = []
    await r.set('sk:p15:perp-fiyat', JSON.stringify({ alindiMs: simdi - 1_500, fiyatlar: { BTCUSDT: { fiyat: 1, zamanMs: simdi - 1_500 } } }), { PX: 60_000 })
    expect(await perpSonIslemFiyati('BTCUSDT', simdi, ortam(r, d))).toEqual({ fiyat: 75871.2, zamanMs: 1793998886506 })
    expect(d).toEqual(['fiyat'])
  })

  it('aynı anda gelen istekler tek isteğe birleşir; bozuk gövde / 5xx → null (uydurma fiyat yok); listede olmayan sembol null', async () => {
    const simdi = T0 + 10_000
    const d: string[] = []
    const o = ortam(new SahteRedis(() => simdi), d)
    const sonuc = await Promise.all(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BTCUSDT'].map((s) => perpSonIslemFiyati(s, simdi, o)))
    expect([d.length, sonuc.every((x) => x !== null)]).toEqual([1, true])
    expect(await perpSonIslemFiyati('DOGEUSDT', simdi, o)).toBeNull()
    for (const bozuk of [{ status: 200, data: { hata: 1 } }, { status: 200, data: [{ symbol: 'BTCUSDT', price: 'x', time: 1 }] }, { status: 503, data: FIYATLAR }]) {
      expect(await perpSonFiyatlari(simdi, ortam(new SahteRedis(() => simdi), [], () => bozuk))).toBeNull()
    }
  })
})

describe('Ö · kaynak öneki (DENETIM-INIS-SP15-M2 N2)', () => {
  it('P15 öneki son işlem ZAMANI taşır ve P08 önekinden (aggTrade kimliği) ayrı: P08 `canliAcilisMi` P15 kaynağını tanımaz', () => {
    expect(P15_KAYNAK_ONEKI).toBe('perp-son-islem-t:')
    expect([canliAcilisMi('perp-son-islem:3473920107'), canliAcilisMi(`${P15_KAYNAK_ONEKI}1793998886506`)]).toEqual([true, false])
  })
})

describe('B · IP bütçesi (`market:fapi` sayacı, mark-klines ile ortak)', () => {
  it('sayaç + 2 > tavan → kaynağa gidilmez; borsa başlığı sayacı düzeltir; 429 → Retry-After beklemesi, süresince gidilmez', async () => {
    let simdi = T0 + 10_000
    const r = new SahteRedis(() => simdi)
    const d: string[] = []
    await r.set(fapiAgirlikAnahtari(simdi), String(P15_FAPI_TAVANI - 1))
    expect(await perpSonFiyatlari(simdi, ortam(r, d))).toBeNull()
    expect(d).toEqual([])
    await r.set(fapiAgirlikAnahtari(simdi), '10')
    await perpSonFiyatlari(simdi, ortam(r, d, () => ({ status: 200, headers: { 'x-mbx-used-weight-1m': '37' }, data: FIYATLAR })))
    expect(await r.get(fapiAgirlikAnahtari(simdi))).toBe('37')
    simdi += 2_000
    const yasak = ortam(r, d, () => ({ status: 429, headers: { 'retry-after': '30' }, data: [] }))
    expect(await perpSonFiyatlari(simdi, yasak)).toBeNull()
    expect(Number(await r.get(FAPI_BEKLE_ANAHTARI))).toBe(simdi + 30_000)
    const n = d.length
    simdi += 5_000
    expect(await perpSonFiyatlari(simdi, ortam(r, d))).toBeNull()
    expect(d.length).toBe(n)
    simdi += 30_000
    expect(await perpSonFiyatlari(simdi, ortam(r, d))).not.toBeNull()
  })
})

describe('T · taker payı', () => {
  it('3 sn ortak bellek (iki süreç); `[9] ÷ [5]`; bütçe dolu → null', async () => {
    let simdi = T0 + 10_000
    const r = new SahteRedis(() => simdi)
    const d: string[] = []
    expect((await perpTakerPayiBellekli('BTCUSDT', '15m', T0, simdi, ortam(r, d)))?.pay).toBe(0.25)
    simdi += 2_000
    await perpTakerPayiBellekli('BTCUSDT', '15m', T0, simdi, ortam(r, d))
    expect(d).toEqual(['klines'])
    simdi += 1_500
    await perpTakerPayiBellekli('BTCUSDT', '15m', T0, simdi, ortam(r, d))
    expect(d).toEqual(['klines', 'klines'])
    await r.set(fapiAgirlikAnahtari(simdi), String(P15_FAPI_TAVANI))
    expect(await perpTakerPayiBellekli('ETHUSDT', '15m', T0, simdi, ortam(r, d))).toBeNull()
    expect(d).toEqual(['klines', 'klines'])
  })
})

describe('Y · yük (gerçek ağırlıklarla, 60 sn)', () => {
  it('sunucu işi + iki oyuncunun beklemesi: dakikalık ağırlık ≤ %10 IP (240); eski `aggTrades` yolu 3600 idi', async () => {
    let simdi = T0 + 1_000
    const r = new SahteRedis(() => simdi)
    const d: string[] = []
    const worker = ortam(r, d), api = ortam(r, d)
    const SYMS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']
    for (let s = 0; s < 60; s++) {
      for (const x of SYMS) await perpSonIslemFiyati(x, simdi, worker) // sunucu işi tik
      for (let oyuncu = 0; oyuncu < 2; oyuncu++) {
        for (const x of SYMS) await perpSonIslemFiyati(x, simdi + 100, api) // bekleme canlı
        for (const x of SYMS) await perpTakerPayiBellekli(x, '15m', T0, simdi + 100, api) // «bu mum» + açık çağrı rozeti
      }
      simdi += 1_000
    }
    const agirlik = d.filter((x) => x === 'fiyat').length * 2 + d.filter((x) => x === 'klines').length
    expect(agirlik).toBeLessThanOrEqual(2400 * 0.1)
    expect([d.filter((x) => x === 'fiyat').length, d.filter((x) => x === 'klines').length, agirlik]).toEqual([60, 60, 180]) // ölçüldü: %7,5
  })
})

describe('S · X26 süreçler arası tek uçuş + atomik sayaç (DENETIM-INIS-SP15-M2 N3)', () => {
  it('iki süreç (ayrı süreç belleği, aynı Redis) aynı anda okur → kaynağa TEK istek; ikisi de aynı tabloyu alır; kilit bırakılır', async () => {
    const simdi = T0 + 10_000
    const r = new SahteRedis(() => simdi)
    const d: string[] = []
    const yavas = (o: P15PerpOrtami): P15PerpOrtami => ({
      ...o,
      getir: async (url, p) => (await new Promise((ok) => setTimeout(ok, 30)), o.getir(url, p)),
      uyu: (ms) => new Promise((ok) => setTimeout(ok, Math.min(ms, 10))),
    })
    const [a, b] = await Promise.all([perpSonFiyatlari(simdi, yavas(ortam(r, d))), perpSonFiyatlari(simdi, yavas(ortam(r, d)))])
    expect(d).toEqual(['fiyat'])
    expect([a?.fiyatlar.BTCUSDT, b?.fiyatlar.BTCUSDT]).toEqual([{ fiyat: 75871.2, zamanMs: 1793998886506 }, { fiyat: 75871.2, zamanMs: 1793998886506 }])
    expect(await r.get(P15_FIYAT_KILIDI)).toBeNull()
    expect(await r.get(fapiAgirlikAnahtari(simdi))).toBe('2') // tek ayırma
  })

  it('kilit başka süreçte ve bellek gelmiyor → bekleyen kaynağa gitmez, sınırlı bekler, null (dürüst OFFLINE); kilit sahibi yazınca alır', async () => {
    const simdi = T0 + 10_000
    const r = new SahteRedis(() => simdi)
    const d: string[] = []
    await r.set(P15_FIYAT_KILIDI, 'baska-surec', { PX: 3000 })
    let uyku = 0
    const o: P15PerpOrtami = { ...ortam(r, d), uyu: async () => void uyku++ }
    expect(await perpSonFiyatlari(simdi, o)).toBeNull()
    expect([d, uyku]).toEqual([[], P15_KILIT_BEKLE_DENEME])
    // kilit sahibi (başka süreç, bizden 40 ms SONRA aldı) belleğe yazınca bekleyen onu kullanır
    uyku = 0
    const o2: P15PerpOrtami = {
      ...ortam(r, d),
      uyu: async () => {
        if (++uyku === 3) await r.set(P15_FIYAT_ANAHTARI, JSON.stringify({ alindiMs: simdi + 40, fiyatlar: { BTCUSDT: { fiyat: 7, zamanMs: simdi + 30 } } }), { PX: 1000 })
      },
    }
    expect(await perpSonIslemFiyati('BTCUSDT', simdi, o2)).toEqual({ fiyat: 7, zamanMs: simdi + 30 })
    expect([d, uyku]).toEqual([[], 3])
  })

  it('aynı süreçte eşzamanlı istekler süreç içi uçuşa katılır: kilit beklemesine (uyku) hiç girmez', async () => {
    const simdi = T0 + 10_000
    const d: string[] = []
    let uyku = 0
    const o: P15PerpOrtami = { ...ortam(new SahteRedis(() => simdi), d), uyu: async () => void uyku++ }
    const sonuc = await Promise.all(['BTCUSDT', 'ETHUSDT', 'SOLUSDT'].map((x) => perpSonIslemFiyati(x, simdi, o)))
    expect([d, uyku, sonuc.every((x) => x !== null)]).toEqual([['fiyat'], 0, true])
  })

  it('kilit sahibinin isteği düşerse kilit yine bırakılır (sonraki tik bekletilmez)', async () => {
    const simdi = T0 + 10_000
    const r = new SahteRedis(() => simdi)
    expect(await perpSonFiyatlari(simdi, ortam(r, [], () => ({ status: 503, data: [] })))).toBeNull()
    expect(await r.get(P15_FIYAT_KILIDI)).toBeNull()
  })

  it('atomik ayırma: sayaç tavan − 3, iki süreç aynı anda 2 ister → yalnız biri geçer, sayaç tavan − 1 (get + set ikisini de geçirirdi)', async () => {
    const simdi = T0 + 10_000
    const r = new SahteRedis(() => simdi)
    await r.set(fapiAgirlikAnahtari(simdi), String(P15_FAPI_TAVANI - 3))
    const sonuc = await Promise.all([fapiAyir(r as never, simdi, 2, P15_FAPI_TAVANI, 'a'), fapiAyir(r as never, simdi, 2, P15_FAPI_TAVANI, 'b')])
    expect(sonuc.map((x) => x.tamam).sort()).toEqual([false, true])
    expect(await r.get(fapiAgirlikAnahtari(simdi))).toBe(String(P15_FAPI_TAVANI - 1))
  })
})

void PERP_KLINES_URL

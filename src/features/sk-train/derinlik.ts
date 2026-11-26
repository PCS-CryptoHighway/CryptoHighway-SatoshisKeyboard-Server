/**
 * TRAIN · DERİNLİK — Binance spot `GET /api/v3/depth` (anahtarsız) · TS-2f (2026-10-02)
 * TRAIN-MIMARI-NOTU §3.6: coin kapsamı dışındaki semboller (P07'nin orta ve
 * sığ pariteleri) için kline değil DEFTER gerekir. Kline WS eklenmez,
 * paylaşılan `binance.service.ts`e dokunulmaz; kalıp `kalip/likidite.ts`.
 *
 * ═══ KAYNAK ══════════════════════════════════════════════════════════════
 * `data-api.binance.vision` (yalnız piyasa verisi; FKEZ4MKK) → yedek
 * `api.binance.com` (pilot `_canli.js` REST sırası; KARAR 33 "yedek = başka
 * gerçek kaynak"). Sonuç SON denenen kaynağınkidir (pilot `getJSON` gibi).
 * UYDURMA YOK: cevap yoksa / bozuksa `OFFLINE`; boş taraf başarının şekli
 * sayılmaz (seçimde ince defter, dolumda VOID — karar kalıbın).
 *
 * ═══ HIZ SINIRI (ölçüldü 2026-10-01 22:58Z) ══════════════════════════════
 * `exchangeInfo.rateLimits`: REQUEST_WEIGHT 6000 / 1 dk (IP). depth ağırlığı
 * limit 100 → 5, limit 500 → 25 (FKPPYCCG; `x-mbx-used-weight-1m` farkıyla
 * ölçüldü: 95 → 100 ve 45 → 70; geçersiz sembolün 400'ü de 5 yer).
 *   Sınır IP başınadır → durum TEK (iki kaynak ortak): yedeğe kaçmak sınırı
 *   delmenin yolu olamaz.
 *   (1) Her cevabın `x-mbx-used-weight-1m` başlığı okunur; aynı dakikada
 *       kullanılan + bu istek > tavan ise İSTEK ATILMAZ → OFFLINE HIZ_SINIRI.
 *   (2) 429 / 418 → `Retry-After` (sn) boyunca istek yok; başlık yoksa dakika
 *       sınırına kadar. Binance: 429'dan sonra geri çekilmeyen IP 418 ile
 *       yasaklanır.
 *   (3) 429/418 "sembol yok" DEĞİLDİR (pilot her 4xx'i öyle sayıyordu: hız
 *       sınırında sessizce başka parite seçilirdi) → OFFLINE.
 *
 * ═══ ÖNBELLEK (klines kalıbı; Redis yumuşak bağımlılık) ══════════════════
 * Anahtar `market:depth:<SYM>:<limit>`, ömür = pilotun yenileme aralığı
 * (limit 100 → 3000 ms, limit 500 → 2500 ms; FKPPYCCG kullanım 153–154).
 * Okuyan `enErkenMs` verirse daha önce alınmış defter KULLANILMAZ (dolum
 * kilitten KILIT_SN sonraki defterden; eski defter dolum veremez). Hata
 * önbelleğe yazılmaz.
 */
import axios from 'axios'

import logger from '../../core/config/logger'
import redisClient from '../../core/config/redis'
import { SPOT_IP_SINIRI, spotAyir, spotCevapYaz, type SpotRedisi } from '../market/spot.butce'
import { BINANCE_AJANI } from './binance.ajani'
import type { CanliDefter, DerinlikSonucu, Kademe } from './kalip/likidite'
import { SEMBOL_DESENI, defterBiciminiDenetle } from './kalip/likidite'

export const DERINLIK_KAYNAKLARI = [
  'https://data-api.binance.vision/api/v3/depth',
  'https://api.binance.com/api/v3/depth',
] as const

/** depth ağırlığı (FKPPYCCG; ölçüldü). Yalnız pilotun iki limiti açık. */
export const DERINLIK_AGIRLIGI: Readonly<Record<number, number>> = { 100: 5, 500: 25 }

/** REQUEST_WEIGHT tavanı, 1 dk, IP başına (`exchangeInfo.rateLimits`, ölçüldü). */
export const AGIRLIK_TAVANI_DK = 6000

/** Önbellek ömrü = pilotun aynı derinliği yenileme aralığı (ms). */
export const DERINLIK_ONBELLEK_MS: Readonly<Record<number, number>> = { 100: 3000, 500: 2500 }

/** `klines.service.ts` ile aynı istek zaman aşımı. */
export const DERINLIK_ZAMAN_ASIMI_MS = 10_000

const DAKIKA_MS = 60_000

export const derinlikOnbellekAnahtari = (sembol: string, limit: number) => `market:depth:${sembol}:${limit}`

interface HizDurumu {
  /** Son okunan ağırlığın dakikası (epoch ms / 60 000). */
  dakika: number
  kullanilan: number
  /** 429/418 sonrası bu ana kadar istek yok. */
  bekleBitisMs: number
}
/** Süreç başına tek durum (IP sınırı; iki kaynak ortak). */
const h: HizDurumu = { dakika: -1, kullanilan: 0, bekleBitisMs: 0 }

/** İzleme/test: hız durumu (kopya). */
export function derinlikHizDurumu(): Readonly<HizDurumu> {
  return { ...h }
}
/** Test: hız durumunu sıfırla. */
/**
 * X52 (DENETIM-INIS-X43 N2): süreç içi başlık durumu (`h`) KALIR; ayrıca her istek ORTAK spot IP sayacından ayırır ve cevabı
 * oraya yazar (`market/spot.butce.ts`; iki host tek sayaç, ölçüldü) — 429/418 `market:spot:bekle`'ye düşer, klines yolları da
 * durur (418 yasak riski). Ayırma tavanı IP sınırı (`SPOT_IP_SINIRI` 6000; tavan sırası `spot.butce.ts`).
 */
export const DERINLIK_SPOT_TAVANI = SPOT_IP_SINIRI
let spotRedisi: SpotRedisi = redisClient as unknown as SpotRedisi
/** Test: ortak spot kapısının Redis'i (verilmezse üretim istemcisi). */
export function derinlikSpotRedisiniAyarla(r?: SpotRedisi): void {
  spotRedisi = r ?? (redisClient as unknown as SpotRedisi)
}
export function derinlikHizDurumunuSifirla(): void {
  Object.assign(h, { dakika: -1, kullanilan: 0, bekleBitisMs: 0 })
}

const baslik = (h: unknown, ad: string): string | undefined => {
  const v = (h as Record<string, unknown> | undefined)?.[ad]
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined
}

/** Binance gövdesi → sayılı defter (pilot `CK.depth`: `+fiyat, +adet`). Biçim bozuksa null. */
export function hamDefterCevir(govde: unknown): { lastUpdateId: number; bids: Kademe[]; asks: Kademe[] } | null {
  if (!govde || typeof govde !== 'object') return null
  const g = govde as { lastUpdateId?: unknown; bids?: unknown; asks?: unknown }
  if (typeof g.lastUpdateId !== 'number' || !Number.isInteger(g.lastUpdateId) || !Array.isArray(g.bids) || !Array.isArray(g.asks)) return null
  const cevir = (a: unknown[]): Kademe[] | null => {
    const out: Kademe[] = []
    for (const x of a) {
      if (!Array.isArray(x) || x.length < 2 || typeof x[0] !== 'string' || typeof x[1] !== 'string') return null
      out.push([+x[0], +x[1]])
    }
    return out
  }
  const bids = cevir(g.bids)
  const asks = cevir(g.asks)
  if (!bids || !asks) return null
  if (defterBiciminiDenetle({ bids, asks })) return null
  return { lastUpdateId: g.lastUpdateId, bids, asks }
}

/**
 * Gerçek defter al. `enErkenMs`: bu andan önce alınmış (önbellekteki) defter
 * kabul edilmez. `saat` yalnız test için (varsayılan duvar saati).
 */
export async function derinlikAl(
  sembol: string,
  limit: number,
  secenek: { enErkenMs?: number; saat?: () => number } = {},
): Promise<DerinlikSonucu> {
  if (!SEMBOL_DESENI.test(sembol)) throw new RangeError(`train: geçersiz sembol: ${sembol}`)
  const agirlik = DERINLIK_AGIRLIGI[limit]
  if (!agirlik) throw new RangeError(`train: desteklenmeyen derinlik: ${limit}`)
  // #436 istisna: Binance defter önbelleği tazeliği (`alindiMs`) borsanın duvar saatiyle sayılır; sunum ofseti buraya girmez (Train duvar saatinde, #436 yol 1).
  const saat = secenek.saat ?? Date.now
  const enErken = secenek.enErkenMs ?? Number.NEGATIVE_INFINITY
  const anahtar = derinlikOnbellekAnahtari(sembol, limit)

  try {
    const tutulan = await redisClient.get(anahtar)
    if (tutulan) {
      const d = JSON.parse(tutulan) as CanliDefter
      if (d.alindiMs >= enErken) return { durum: 'VAR', defter: d }
    }
  } catch (err) {
    logger.warn('sk-train.derinlik.cache.read_failed', { err: String(err) })
  }

  let son: DerinlikSonucu = { durum: 'OFFLINE', sebep: 'BAG' }
  for (const url of DERINLIK_KAYNAKLARI) {
    const once = saat()
    if (h.bekleBitisMs > once || (h.dakika === Math.floor(once / DAKIKA_MS) && h.kullanilan + agirlik > AGIRLIK_TAVANI_DK)) {
      son = { durum: 'OFFLINE', sebep: 'HIZ_SINIRI' }
      continue
    }
    if (!(await spotAyir(spotRedisi, once, agirlik, DERINLIK_SPOT_TAVANI, 'derinlik')).tamam) {
      son = { durum: 'OFFLINE', sebep: 'HIZ_SINIRI' } // ortak sayaç dolu ya da borsa beklemesi (iki host aynı IP)
      continue
    }
    let cevap: { status: number; headers: unknown; data: unknown }
    try {
      cevap = await axios.get(url, {
        params: { symbol: sembol, limit },
        headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' },
        httpsAgent: BINANCE_AJANI, // S-P07 B3: açık bağlantı (yeni TLS ≈ 2,3 sn)
        timeout: DERINLIK_ZAMAN_ASIMI_MS,
        validateStatus: () => true,
      })
    } catch (err) {
      logger.warn('sk-train.derinlik.fetch_failed', { sembol, limit, url, error: String((err as Error)?.message ?? err) })
      son = { durum: 'OFFLINE', sebep: 'BAG' }
      continue
    }
    const alindiMs = saat()
    const dakika = Math.floor(alindiMs / DAKIKA_MS)
    await spotCevapYaz(spotRedisi, alindiMs, cevap, 'derinlik', (dakika + 1) * DAKIKA_MS - alindiMs) // başlık farkı + 429/418 ortak bekleme (başlıksız → dakika sonu, aşağıdaki kural)
    const okunan = Number(baslik(cevap.headers, 'x-mbx-used-weight-1m'))
    if (Number.isFinite(okunan)) {
      h.dakika = dakika
      h.kullanilan = okunan
    } else if (h.dakika === dakika) {
      h.kullanilan += agirlik
    } else {
      h.dakika = dakika
      h.kullanilan = agirlik
    }
    if (cevap.status === 429 || cevap.status === 418) {
      const sn = Number(baslik(cevap.headers, 'retry-after'))
      h.bekleBitisMs = Number.isFinite(sn) && sn > 0 ? alindiMs + sn * 1000 : (dakika + 1) * DAKIKA_MS
      logger.warn('sk-train.derinlik.rate_limited', { url, status: cevap.status, bekleBitisMs: h.bekleBitisMs })
      son = { durum: 'OFFLINE', sebep: 'HIZ_SINIRI' }
      continue
    }
    if (cevap.status >= 400 && cevap.status < 500) {
      son = { durum: 'SEMBOL_YOK', http: cevap.status }
      continue
    }
    if (cevap.status !== 200) {
      son = { durum: 'OFFLINE', sebep: 'BAG' }
      continue
    }
    const ham = hamDefterCevir(cevap.data)
    if (!ham) {
      logger.warn('sk-train.derinlik.malformed', { sembol, limit, url })
      son = { durum: 'OFFLINE', sebep: 'BOZUK' }
      continue
    }
    const defter: CanliDefter = { sembol, limit, alindiMs, kaynak: new URL(url).host, ...ham }
    try {
      await redisClient.set(anahtar, JSON.stringify(defter), { PX: DERINLIK_ONBELLEK_MS[limit] })
    } catch (err) {
      logger.warn('sk-train.derinlik.cache.write_failed', { err: String(err) })
    }
    return { durum: 'VAR', defter }
  }
  return son
}

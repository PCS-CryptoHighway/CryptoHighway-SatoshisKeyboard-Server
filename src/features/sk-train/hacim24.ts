/**
 * TRAIN · 24 SAAT HACMİ — Binance spot `GET /api/v3/ticker/24hr` (anahtarsız) · S-P07 (2026-11-01)
 * P07-PLAN §4 S3: kare 2 sütunları tahminden önce paritenin 24 saat hacmini (quote, USDT) ve değişimini
 * gösterir (pilot `CK.ticker24`, dakikada bir: `HACIM_YENILEME_MS`). Kalıp `derinlik.ts`.
 *
 * ═══ KAYNAK ══════════════════════════════════════════════════════════════
 * `data-api.binance.vision` → yedek `api.binance.com` (derinlik ile aynı sıra). UYDURMA YOK: cevap yoksa /
 * bozuksa `OFFLINE`; 4xx (429/418 hariç) `SEMBOL_YOK`.
 *
 * ═══ HIZ SINIRI (ölçüldü 2026-11-01) ═════════════════════════════════════
 * Tek sembollü ticker/24hr ağırlığı **2** (`x-mbx-used-weight-1m` 4 → 6, 8 → 10; iki kaynakta aynı).
 * Tavan IP başına 6000/dk; her cevabın başlığı IP'nin GERÇEK kullanımını taşır (derinlik istekleri dahil),
 * burada okunur: kullanılan + 2 > tavan ise istek atılmaz → OFFLINE HIZ_SINIRI; 429/418 → `Retry-After`.
 *
 * ═══ ÖNBELLEK ════════════════════════════════════════════════════════════
 * Anahtar `market:ticker24:<SYM>`, ömür = ders sabiti `HACIM_YENILEME_MS` (çağıran verir; P07 60 000).
 * Sembol başına ortak → Binance yükü oyuncu sayısından bağımsız. Hata önbelleğe yazılmaz.
 *
 * ═══ ORTAK OKUYUCU (K163 c, 2026-11-16) ══════════════════════════════════
 * Aynı istek, aynı önbellek anahtarı market `/market/tickers` açılışını da besler (`market/acilis24.ts`):
 * `ticker24Al` gövdeden `openPrice` + `openTime`ı da ayrıştırır (`acilis` · `acilisMs`; gövdede yoksa / bozuksa
 * alan YOK, uydurma yok) ve önbelleğe tam kaydı yazar. Train `hacim24Al` bu kaydın eski dört alanını döndürür:
 * Train davranışı, ağırlığı ve sözleşmesi aynen. Ağırlık değişmez (aynı istek, 2; 2026-11-16 yeniden ölçüldü:
 * BTCUSDT 0 → 2, PAXGUSDT 2 → 4).
 */
import axios from 'axios'

import logger from '../../core/config/logger'
import redisClient from '../../core/config/redis'
import { SPOT_IP_SINIRI, spotAyir, spotCevapYaz, type SpotRedisi } from '../market/spot.butce'
import { BINANCE_AJANI } from './binance.ajani'
import { SEMBOL_DESENI } from './kalip/likidite'

export const HACIM24_KAYNAKLARI = [
  'https://data-api.binance.vision/api/v3/ticker/24hr',
  'https://api.binance.com/api/v3/ticker/24hr',
] as const

/** Tek sembol ağırlığı (ölçüldü 2026-11-01). */
export const HACIM24_AGIRLIGI = 2
/** REQUEST_WEIGHT tavanı, 1 dk, IP başına (derinlik.ts ile aynı ölçüm). */
export const HACIM24_TAVAN_DK = 6000
export const HACIM24_ZAMAN_ASIMI_MS = 10_000

const DAKIKA_MS = 60_000

export const hacim24OnbellekAnahtari = (sembol: string) => `market:ticker24:${sembol}`

/** 24 saatlik özet (pilot `t24.quoteVolume`, `t24.priceChangePercent`). */
export interface Hacim24 {
  sembol: string
  /** Quote hacmi (USDT). */
  hacimUsd: number
  /** Son 24 saat değişimi, % (Binance `priceChangePercent`). */
  degisimYuzde: number
  alindiMs: number
}

/** K163: önbellekteki tam kayıt — Train özeti + kayan 24 saat penceresinin açılışı (Binance `openPrice` · `openTime`). */
export interface Ticker24 extends Hacim24 {
  /** Binance `openPrice` (USDT); gövdede yoksa / sonlu pozitif değilse alan YOK. */
  acilis?: number
  /** Binance `openTime` (ms, pencerenin başı); `acilis` ile birlikte var ya da yok. */
  acilisMs?: number
}

export type Ticker24Sonucu =
  | { durum: 'VAR'; ozet: Ticker24 }
  | { durum: 'SEMBOL_YOK'; http: number }
  | { durum: 'OFFLINE'; sebep: 'BAG' | 'HIZ_SINIRI' | 'BOZUK' }

export type Hacim24Sonucu =
  | { durum: 'VAR'; hacim: Hacim24 }
  | { durum: 'SEMBOL_YOK'; http: number }
  | { durum: 'OFFLINE'; sebep: 'BAG' | 'HIZ_SINIRI' | 'BOZUK' }

interface HizDurumu {
  dakika: number
  kullanilan: number
  bekleBitisMs: number
}
const h: HizDurumu = { dakika: -1, kullanilan: 0, bekleBitisMs: 0 }

/** Test: hız durumunu sıfırla. */
/**
 * X52 (DENETIM-INIS-X43 N2): süreç içi başlık durumu (`h`) KALIR; ayrıca her istek ORTAK spot IP sayacından ayırır ve cevabı
 * oraya yazar (`market/spot.butce.ts`; iki host tek sayaç, ölçüldü) — 429/418 `market:spot:bekle`'ye düşer, klines yolları da
 * durur (418 yasak riski). Ayırma tavanı IP sınırı (`SPOT_IP_SINIRI` 6000; tavan sırası `spot.butce.ts`).
 */
export const HACIM24_SPOT_TAVANI = SPOT_IP_SINIRI
let spotRedisi: SpotRedisi = redisClient as unknown as SpotRedisi
/** Test: ortak spot kapısının Redis'i (verilmezse üretim istemcisi). */
export function hacim24SpotRedisiniAyarla(r?: SpotRedisi): void {
  spotRedisi = r ?? (redisClient as unknown as SpotRedisi)
}
export function hacim24HizDurumunuSifirla(): void {
  Object.assign(h, { dakika: -1, kullanilan: 0, bekleBitisMs: 0 })
}

const baslik = (b: unknown, ad: string): string | undefined => {
  const v = (b as Record<string, unknown> | undefined)?.[ad]
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined
}

/** Binance gövdesi → özet; sembol eşleşmez ya da sayı sonlu değilse null. */
export function hamHacimCevir(govde: unknown, sembol: string): { hacimUsd: number; degisimYuzde: number } | null {
  if (!govde || typeof govde !== 'object') return null
  const g = govde as { symbol?: unknown; quoteVolume?: unknown; priceChangePercent?: unknown }
  if (g.symbol !== sembol || typeof g.quoteVolume !== 'string' || typeof g.priceChangePercent !== 'string') return null
  const hacimUsd = +g.quoteVolume
  const degisimYuzde = +g.priceChangePercent
  if (!Number.isFinite(hacimUsd) || hacimUsd < 0 || !Number.isFinite(degisimYuzde)) return null
  return { hacimUsd, degisimYuzde }
}

/**
 * K163: Train özeti + açılış. Açılış yalnız `openPrice` sonlu pozitif VE `openTime` pozitif tam sayıysa eklenir;
 * yoksa Train özeti tek başına döner (Train'in VAR / BOZUK ayrımı `hamHacimCevir`de kalır, açılış onu değiştirmez).
 */
export function hamTicker24Cevir(govde: unknown, sembol: string): { hacimUsd: number; degisimYuzde: number; acilis?: number; acilisMs?: number } | null {
  const temel = hamHacimCevir(govde, sembol)
  if (!temel) return null
  const g = govde as { openPrice?: unknown; openTime?: unknown }
  const acilis = typeof g.openPrice === 'string' ? +g.openPrice : NaN
  const acilisMs = typeof g.openTime === 'number' ? g.openTime : NaN
  return Number.isFinite(acilis) && acilis > 0 && Number.isSafeInteger(acilisMs) && acilisMs > 0 ? { ...temel, acilis, acilisMs } : temel
}

/** Gerçek 24 saat özeti (Train); önbellek ömrü `omurMs` (ders sabiti). `saat` yalnız test için. Kayıt ortak okuyucudan, eski dört alan. */
export async function hacim24Al(sembol: string, omurMs: number, secenek: { saat?: () => number } = {}): Promise<Hacim24Sonucu> {
  const r = await ticker24Al(sembol, omurMs, secenek)
  if (r.durum !== 'VAR') return r
  const { sembol: s, hacimUsd, degisimYuzde, alindiMs } = r.ozet
  return { durum: 'VAR', hacim: { sembol: s, hacimUsd, degisimYuzde, alindiMs } }
}

/** K163 ortak okuyucu: Train (`hacim24Al`) + market (`/market/tickers` açılışı) aynı istek, aynı önbellek, aynı hız kapısı. */
export async function ticker24Al(sembol: string, omurMs: number, secenek: { saat?: () => number } = {}): Promise<Ticker24Sonucu> {
  if (!SEMBOL_DESENI.test(sembol)) throw new RangeError(`train: geçersiz sembol: ${sembol}`)
  if (!(omurMs > 0)) throw new RangeError('train: hacim önbellek ömrü pozitif olmalı')
  // #436 istisna: Binance IP bütçesi / önbellek ömrü borsanın duvar saatiyle sayılır; sunum ofseti buraya girmez (Train duvar saatinde, #436 yol 1).
  const saat = secenek.saat ?? Date.now
  const anahtar = hacim24OnbellekAnahtari(sembol)

  try {
    const tutulan = await redisClient.get(anahtar)
    if (tutulan) return { durum: 'VAR', ozet: JSON.parse(tutulan) as Ticker24 }
  } catch (err) {
    logger.warn('sk-train.hacim24.cache.read_failed', { err: String(err) })
  }

  let son: Ticker24Sonucu = { durum: 'OFFLINE', sebep: 'BAG' }
  for (const url of HACIM24_KAYNAKLARI) {
    const once = saat()
    if (h.bekleBitisMs > once || (h.dakika === Math.floor(once / DAKIKA_MS) && h.kullanilan + HACIM24_AGIRLIGI > HACIM24_TAVAN_DK)) {
      son = { durum: 'OFFLINE', sebep: 'HIZ_SINIRI' }
      continue
    }
    if (!(await spotAyir(spotRedisi, once, HACIM24_AGIRLIGI, HACIM24_SPOT_TAVANI, 'hacim24')).tamam) {
      son = { durum: 'OFFLINE', sebep: 'HIZ_SINIRI' } // ortak sayaç dolu ya da borsa beklemesi (iki host aynı IP)
      continue
    }
    let cevap: { status: number; headers: unknown; data: unknown }
    try {
      cevap = await axios.get(url, {
        params: { symbol: sembol },
        headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' },
        httpsAgent: BINANCE_AJANI, // S-P07 B3: açık bağlantı (yeni TLS ≈ 2,3 sn)
        timeout: HACIM24_ZAMAN_ASIMI_MS,
        validateStatus: () => true,
      })
    } catch (err) {
      logger.warn('sk-train.hacim24.fetch_failed', { sembol, url, error: String((err as Error)?.message ?? err) })
      son = { durum: 'OFFLINE', sebep: 'BAG' }
      continue
    }
    const alindiMs = saat()
    const dakika = Math.floor(alindiMs / DAKIKA_MS)
    await spotCevapYaz(spotRedisi, alindiMs, cevap, 'hacim24', (dakika + 1) * DAKIKA_MS - alindiMs) // başlık farkı + 429/418 ortak bekleme (başlıksız → dakika sonu, aşağıdaki kural)
    const okunan = Number(baslik(cevap.headers, 'x-mbx-used-weight-1m'))
    if (Number.isFinite(okunan)) {
      h.dakika = dakika
      h.kullanilan = okunan
    } else if (h.dakika === dakika) {
      h.kullanilan += HACIM24_AGIRLIGI
    } else {
      h.dakika = dakika
      h.kullanilan = HACIM24_AGIRLIGI
    }
    if (cevap.status === 429 || cevap.status === 418) {
      const sn = Number(baslik(cevap.headers, 'retry-after'))
      h.bekleBitisMs = Number.isFinite(sn) && sn > 0 ? alindiMs + sn * 1000 : (dakika + 1) * DAKIKA_MS
      logger.warn('sk-train.hacim24.rate_limited', { url, status: cevap.status, bekleBitisMs: h.bekleBitisMs })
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
    const ham = hamTicker24Cevir(cevap.data, sembol)
    if (!ham) {
      logger.warn('sk-train.hacim24.malformed', { sembol, url })
      son = { durum: 'OFFLINE', sebep: 'BOZUK' }
      continue
    }
    const ozet: Ticker24 = { sembol, ...ham, alindiMs }
    try {
      await redisClient.set(anahtar, JSON.stringify(ozet), { PX: omurMs })
    } catch (err) {
      logger.warn('sk-train.hacim24.cache.write_failed', { err: String(err) })
    }
    return { durum: 'VAR', ozet }
  }
  return son
}

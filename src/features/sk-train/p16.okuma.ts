/**
 * TRAIN · P16 (`itki`) OKUMALARI — S-P16-2 (P16-PLAN d1 E2 · K7 · K10)
 *
 *  · `p16Piyasa`  — sembol başına son `PIYASA_PENCERESI` kapanmış mumdan piyasanın yolları + son itkiler + oluşan mum için
 *                   aralık birimi (ATR, son ATR_LOOK) ve ort. hacim (son VOL_N). API SÜRECİNDE, kapanış başına BİR okuma
 *                   (bellek anahtarı sembol · aralık · hazır mum); okunamazsa null (worker belleği API'den görünmez, d1 E2).
 *  · `acikMum`    — oluşan (açık) mum: `api/v3/klines?limit=1&startTime=<açılış>`; dönen satırın açılışı istenenle aynı
 *                   değilse ya da ağ hatasında null (K10, «—»); 3 sn bellek.
 * Enjekte edilebilir (`P16Okuyuculari`): kayıt eki ve testler aynı yolu kullanır.
 */
import axios from 'axios';

import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';
import type { Mum } from '../market/klines.service';
import { wilderAtr } from './atr';
import { BINANCE_AJANI } from './binance.ajani';
import { piyasaYollari, type ItkiMumu, type ItkiSabitleri, type ItkiSonucYolu } from './kalip/itki';

export interface AcikMum { openTime: number; open: number; high: number; low: number; close: number; volume: number }

/**
 * P16 okuyucuları. `mumlar` DELİĞE DAYANIKLI: borsanın verdiği kapanmış mumları olduğu gibi döndürür (delik varsa dizide de
 * delik kalır; `sonKapanmisMumlar` gibi bütün diziyi null yapmaz — DENETIM-INIS-SP16-2 Ş2, K3 c). Okunamazsa null.
 */
export interface P16Okuyuculari {
  mumlar(sembol: string, aralik: string, baslangicMs: number, limit: number): Promise<Mum[] | null>;
  acikMum(sembol: string, aralik: string, acilisMs: number): Promise<AcikMum | null>;
}

// ─── Spot ağırlık bütçesi (Ş2; P15-M2 `market:fapi` emsali — spot sayacı yoktu, açıldı) ─────────────

export const SPOT_KLINES = 'https://api.binance.com/api/v3/klines';
/** Spot `klines` ağırlığı (limit 1–1000: 2; Binance REQUEST_WEIGHT). */
export const SPOT_KLINES_AGIRLIGI = 2;
/** Spot IP sınırı 6000/dk (`derinlik.ts` › AGIRLIK_TAVANI_DK); P16 yarısını aşmaz (P02/P03/P05 hatları ve derinliğe pay). */
export const P16_SPOT_TAVANI = 3000;
export const SPOT_BEKLE_ANAHTARI = 'market:spot:bekle';
export const spotAgirlikAnahtari = (simdiMs: number) => `market:spot:agirlik:${Math.floor(simdiMs / 60_000)}`;

export interface P16SpotOrtami {
  redis: Pick<typeof redisClient, 'get' | 'set'>;
  getir(url: string, params: Record<string, string | number>): Promise<{ status: number; headers: unknown; data: unknown }>;
  saat(): number;
}

export function varsayilanP16SpotOrtami(): P16SpotOrtami {
  return {
    redis: redisClient,
    getir: (url, params) => axios.get(url, { params, headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' }, httpsAgent: BINANCE_AJANI, timeout: 10_000, validateStatus: () => true }),
    saat: () => Date.now(),
  };
}

/**
 * Spot bütçe kapısı (tek yer): borsa bekletiyorsa ya da bu dakikanın sayacı + bir klines ağırlığı P16 tavanını aşıyorsa false.
 * Sayaç okunamazsa true (sayaç yalnız fren; okunamaması isteği durdurmaz — S-P16-2 Ş2 kuralı aynen). X37: sunucu işinin
 * ağ hatası sonrası yeniden denemesi de bu kapıdan geçer.
 */
export async function spotButcesiVarMi(redis: P16SpotOrtami['redis'], simdi: number): Promise<boolean> {
  try {
    const bekle = Number(await redis.get(SPOT_BEKLE_ANAHTARI));
    if (Number.isFinite(bekle) && bekle > simdi) return false;
    const kullanilan = Number((await redis.get(spotAgirlikAnahtari(simdi))) ?? 0);
    if (Number.isFinite(kullanilan) && kullanilan + SPOT_KLINES_AGIRLIGI > P16_SPOT_TAVANI) {
      logger.warn('sk.train.p16_spot_budget', { kullanilan, tavan: P16_SPOT_TAVANI });
      return false;
    }
  } catch (err) {
    logger.warn('sk.train.p16_spot_budget_read_failed', { err: String(err) });
  }
  return true;
}

/** Bütçeli spot klines: bekleme ya da sayaç + 2 > tavan → istek yok (null); başlık sayacı düzeltir; 429/418 → bekleme. */
export async function spotKlines(o: P16SpotOrtami, params: Record<string, string | number>): Promise<unknown[] | null> {
  const simdi = o.saat();
  if (!(await spotButcesiVarMi(o.redis, simdi))) return null;
  let cevap: { status: number; headers: unknown; data: unknown };
  try {
    cevap = await o.getir(SPOT_KLINES, params);
  } catch (error) {
    logger.warn('sk.train.p16_spot_klines_failed', { error: String((error as Error)?.message ?? error) });
    return null;
  }
  try {
    const anahtar = spotAgirlikAnahtari(simdi);
    const once = Number((await o.redis.get(anahtar)) ?? 0);
    const borsa = Number((cevap.headers as Record<string, unknown> | undefined)?.['x-mbx-used-weight-1m']);
    await o.redis.set(anahtar, String(Math.max((Number.isFinite(once) ? once : 0) + SPOT_KLINES_AGIRLIGI, Number.isFinite(borsa) ? borsa : 0)), { PX: 61_000 });
    if (cevap.status === 429 || cevap.status === 418) {
      const ra = Number((cevap.headers as Record<string, unknown> | undefined)?.['retry-after']);
      const sn = Number.isFinite(ra) && ra > 0 ? ra : 60;
      await o.redis.set(SPOT_BEKLE_ANAHTARI, String(simdi + sn * 1000), { PX: sn * 1000 });
    }
  } catch (err) {
    logger.warn('sk.train.p16_spot_budget_write_failed', { err: String(err) });
  }
  return cevap.status === 200 && Array.isArray(cevap.data) ? cevap.data : null;
}

const sayi = (v: unknown) => Number(v);
/** Klines satırı → kapanmış mum (bozuksa null). */
function mumSatiri(s: unknown): Mum | null {
  if (!Array.isArray(s) || s.length < 7) return null;
  const [t, o, h, l, c, v, T] = s.slice(0, 7).map(sayi);
  if (![t, o, h, l, c, v, T].every(Number.isFinite) || !(h! >= l!)) return null;
  return { openTime: t!, open: o!, high: h!, low: l!, close: c!, volume: v!, closeTime: T! };
}

const ACIK_MEMO_MS = 3000;
const acikMemo = new Map<string, { anMs: number; p: Promise<AcikMum | null> }>();

/** Üretim okuyucuları (spot, anahtarsız, bütçeli). */
export function varsayilanP16Okuyuculari(o: P16SpotOrtami = varsayilanP16SpotOrtami()): P16Okuyuculari {
  return {
    async mumlar(sembol, aralik, baslangicMs, limit) {
      const d = await spotKlines(o, { symbol: sembol, interval: aralik, startTime: baslangicMs, limit });
      if (!d) return null;
      const m = d.map(mumSatiri);
      return m.every((x): x is Mum => x !== null) ? m : null;
    },
    acikMum(sembol, aralik, acilisMs) {
      const anahtar = `${sembol}|${aralik}|${acilisMs}`;
      const simdi = o.saat();
      const m = acikMemo.get(anahtar);
      if (m && simdi - m.anMs < ACIK_MEMO_MS) return m.p;
      const p = spotKlines(o, { symbol: sembol, interval: aralik, startTime: acilisMs, limit: 1 }).then((d) => acikMumSatiri(d ? d[0] : null, acilisMs));
      acikMemo.set(anahtar, { anMs: simdi, p });
      for (const [k, v] of acikMemo) if (simdi - v.anMs > 60_000) acikMemo.delete(k);
      return p;
    },
  };
}

/** Klines satırı → açık mum; açılış istenenle aynı değilse ya da sayılar bozuksa null (K10). */
export function acikMumSatiri(satir: unknown, acilisMs: number): AcikMum | null {
  if (!Array.isArray(satir) || satir.length < 6) return null;
  const [t, o, h, l, c, v] = satir.slice(0, 6).map(Number);
  if (t !== acilisMs || ![o, h, l, c, v].every(Number.isFinite) || !(h! >= l!)) return null;
  return { openTime: t!, open: o!, high: h!, low: l!, close: c!, volume: v! };
}

export interface P16PiyasaOkumasi {
  yollar: Record<ItkiSonucYolu | 'bekleyen', number>;
  /** Penceredeki itkiler, en yeni önce. */
  itkiler: Array<ItkiMumu & { yol: ItkiSonucYolu | null }>;
  /** Oluşan mum için aralık birimi (son ATR_LOOK kapanmış) ve ort. hacim (son VOL_N); delik/eksikse null. */
  atr: number | null;
  ortHacim: number | null;
  sonFiyat: number | null;
  /** Son kapanmış mumun açılışı (K10: «bu mum» = bu + IV). */
  sonMumMs: number;
}

const piyasaMemo = new Map<string, Promise<P16PiyasaOkumasi | null>>();

/**
 * Kapanış başına bir okuma (bellek anahtarı sembol · aralık · hazır mum · pencere). Null sonuç da (okunamadı) o kapanış boyunca
 * bellekte kalır → yük oyuncu sayısından bağımsız (Ş2); sonraki kapanışta yeniden denenir.
 */
export function p16Piyasa(c: ItkiSabitleri, sembol: string, hazirMs: number, oku: () => Promise<Mum[] | null>): Promise<P16PiyasaOkumasi | null> {
  const anahtar = `${sembol}|${c.aralik}|${hazirMs}|${c.piyasaPenceresi}`;
  const m = piyasaMemo.get(anahtar);
  if (m) return m;
  const p = (async (): Promise<P16PiyasaOkumasi | null> => {
    const mumlar = (await oku().catch(() => null))?.filter((m) => m.openTime <= hazirMs) ?? null;
    if (!mumlar || mumlar.length === 0) return null;
    const py = piyasaYollari(c, mumlar);
    const n = mumlar.length;
    let delik = false;
    for (let j = Math.max(0, n - c.atrLook); j < n - 1; j++) if (mumlar[j + 1]!.openTime - mumlar[j]!.openTime !== c.ivMs) delik = true;
    let atr: number | null = null;
    try {
      atr = !delik && n >= c.atrLook ? wilderAtr(mumlar.slice(n - c.atrLook), c.atrN) : null;
    } catch {
      atr = null;
    }
    const ortHacim = !delik && n >= c.volN ? mumlar.slice(n - c.volN).reduce((s, x) => s + x.volume, 0) / c.volN : null;
    const { itkiler, ...yollar } = py;
    return { yollar, itkiler: [...itkiler].reverse(), atr, ortHacim, sonFiyat: mumlar[n - 1]!.close, sonMumMs: mumlar[n - 1]!.openTime };
  })();
  piyasaMemo.set(anahtar, p);
  p.catch(() => piyasaMemo.delete(anahtar));
  if (piyasaMemo.size > 64) piyasaMemo.delete(piyasaMemo.keys().next().value!);
  return p;
}

/** Oluşan mumun üç ölçüsü (pilot formMeasure :490): aralık ÷ ATR · hacim ÷ ort · gövde ÷ aralık × 100. */
export function olusanOlcu(m: AcikMum | null, atr: number | null, ortHacim: number | null): { aralikBirim: number; hacimKati: number; govdeYuzdesi: number } | null {
  if (!m || !atr || !ortHacim) return null;
  const aralik = m.high - m.low;
  return { aralikBirim: aralik > 0 ? aralik / atr : 0, hacimKati: m.volume / ortHacim, govdeYuzdesi: aralik > 0 ? (Math.abs(m.close - m.open) / aralik) * 100 : 0 };
}

/** Testler: bellekleri boşalt. */
export function p16BellekleriniSil(): void {
  piyasaMemo.clear();
  acikMemo.clear();
}

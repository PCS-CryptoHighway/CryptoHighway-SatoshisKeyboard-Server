/**
 * TRAIN · P15 PERP OKUMA BÜTÇESİ — S-P15-M2 (DENETIM-INIS-SP15-2 Ş2 · N3; orkestra KARAR 2026-11-06)
 *
 * Kusur (denetim ölçümü): P15 canlı fiyatı `aggTrades?limit=1` ile okunuyordu — ağırlık **20**. Sunucu işi her tikte
 * (1 sn) 3 sembol → 3600/dk > USDⓈ-M IP sınırı 2400/dk → 429, ardından 418 IP yasağı (P08 perp hattı ve
 * `mark-klines` de düşer). `bekleme` her GET'te memosuz +60.
 *
 * Çözüm (ölçüldü 2026-11-07, kamu ucu, `x-mbx-used-weight-1m`):
 *  · Fiyat: `fapi/v2/ticker/price` SEMBOLSÜZ tek istek, ağırlık **2** (tek sembol 1; `aggTrades` 20). `time` alanı
 *    son işlemin zamanıdır — aynı anda okunan `aggTrades` son satırıyla fiyat ve `T` birebir (75871.20 · 1793998886506).
 *  · Ortak bellek: sonuç Redis'te `P15_FIYAT_MEMO_MS` (1 sn) tutulur → API süreci (bekleme · önizleme · karar ·
 *    kopuş taraması) ve worker (sunucu işi) AYNI okumayı paylaşır; süreç içinde aynı anda gelen istekler tek isteğe
 *    birleşir. Taker payı (`klines?limit=1`, ağırlık 1) `P15_TAKER_MEMO_MS` (3 sn) bellekli.
 *  · Bütçe: var olan IP sayacı (`market/fapi.butce.ts` › `fapiAgirlikAnahtari` + `FAPI_BEKLE_ANAHTARI`). Sayaç
 *    `P15_FAPI_TAVANI`nı geçecekse ya da 429/418 beklemesi sürüyorsa kaynağa GİDİLMEZ → null (dürüst OFFLINE,
 *    KARAR 97); sayaç borsanın kendi başlığıyla düzeltilir; 429/418 → `Retry-After` beklemesi yazılır.
 *  · Yük (test, gerçek ağırlıklarla): P15 açıkken dakikada fiyat 60 × 2 = 120 + taker ≤ 3 sembol × 20 × 1 = 60
 *    → **≤ 180/dk = IP bütçesinin %7,5'i** (hedef ≤ %10).
 *
 * Redis yumuşak bağımlılık: okunamazsa süreç içi bellek kullanılır (yük yine sembol başına ≤ 1/sn/süreç).
 *
 * X26 (DENETIM-INIS-SP15-M2 N3): süreç içi tek uçuş iki süreci (API + worker) birleştirmiyordu → en kötü 2 istek/sn
 * (240/dk); sayaç `get` + `set` idi (kayıp ağırlık). Şimdi:
 *  · Süreçler arası tek uçuş: bellek boşsa `SET NX PX` kilidi (`P15_FIYAT_KILIDI`, `P15_KILIT_MS`). Kilidi alamayan
 *    süreç kaynağa GİTMEZ; ortak belleği `P15_KILIT_BEKLE_ADIM_MS` arayla en çok `P15_KILIT_BEKLE_DENEME` kez okur,
 *    gelmezse null (dürüst OFFLINE). Kilidi tutan iş bitince kilidi bırakır (yalnız kendi jetonuysa; X50: tek Lua
 *    komutuyla karşılaştır-sil, `GET`+`DEL` arasında kilit el değiştirse bile başkasınınki silinmez).
 *  · Sayaç: ortak atomik ayırma (`market/fapi.butce.ts` › `fapiAyir` · `fapiCevapYaz`; P08 ve mark-klines aynı).
 */
import axios from 'axios';

import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';
import { P15_FAPI_TAVANI, fapiAyir, fapiCevapYaz, type FapiRedisi } from '../market/fapi.butce';
import { BINANCE_AJANI } from './binance.ajani';
import { takerPayiSatiri, type TakerPayi } from './perp.kaynak';

export const PERP_FIYAT_URL = 'https://fapi.binance.com/fapi/v2/ticker/price';
export const PERP_KLINES_URL = 'https://fapi.binance.com/fapi/v1/klines';
/** Sembolsüz `ticker/price` ağırlığı (ölçüldü 2026-11-07: 1 → 3). */
export const PERP_FIYAT_AGIRLIGI = 2;
/** `klines?limit=1` ağırlığı (denetim ölçümü). */
export const PERP_KLINES_AGIRLIGI = 1;
export const P15_FIYAT_MEMO_MS = 1000;
export const P15_TAKER_MEMO_MS = 3000;
/** IP 2400/dk; P08 perp hattının tavanı 2300, `mark-klines`'ın 1200 — P15 ikisinin arasında (değer `fapi.butce.ts`te). */
export { P15_FAPI_TAVANI } from '../market/fapi.butce';
export const P15_FIYAT_ANAHTARI = 'sk:p15:perp-fiyat';
/** X26 · N3: süreçler arası tek uçuş kilidi; ömrü isteğin p99'unu (≈ 2,4 sn, `binance.ajani.ts`) kapsar. */
export const P15_FIYAT_KILIDI = 'sk:p15:perp-fiyat:ucus';
export const P15_KILIT_MS = 3000;
export const P15_KILIT_BEKLE_ADIM_MS = 100;
/**
 * X50 (DENETIM-INIS-X26 N2): bekleme 25 × 100 ms = 2,5 sn — isteğin p99'u (≈ 2,4 sn) bekleyenin içinde kalır;
 * kilit ömrünün (3 sn) altında, böylece sahibi düşen kilitte bekleyen süreç kilit düşmeden null döner, asılı kalmaz.
 */
export const P15_KILIT_BEKLE_DENEME = 25;
/** X50 (N1): kilit bırakma atomik «karşılaştır-sil» — başka sürecin aldığı kilit silinmez. */
export const P15_KILIT_BIRAK_LUA = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";
/**
 * DENETIM-INIS-SP15-M2 N2: P15 dolum/canlı kaynak öneki — değer borsanın SON İŞLEM ZAMANI (ms). P08'in
 * `perp-son-islem:<aggTrade kimliği>` önekinden ayrı (iki anlam tek önekte yanlış eşleşme doğururdu; `tasfiye.canliAcilisMi`).
 */
export const P15_KAYNAK_ONEKI = 'perp-son-islem-t:';
export const p15TakerAnahtari = (sembol: string, aralik: string, acilisMs: number) => `sk:p15:taker:${sembol}:${aralik}:${acilisMs}`;

export interface PerpFiyati {
  fiyat: number;
  /** Borsanın son işlem zamanı (`time`). */
  zamanMs: number;
}

type Redisimsi = FapiRedisi & Pick<typeof redisClient, 'eval'>;
export interface P15PerpOrtami {
  redis: Redisimsi;
  getir(url: string, params: Record<string, string | number>): Promise<{ status: number; headers: unknown; data: unknown }>;
  /** Kilit beklemesinde adım (test: sahte saat); varsayılan `setTimeout`. */
  uyu?(ms: number): Promise<void>;
}

export function varsayilanP15PerpOrtami(): P15PerpOrtami {
  return {
    redis: redisClient,
    getir: (url, params) =>
      axios.get(url, { params, headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' }, httpsAgent: BINANCE_AJANI, timeout: 10_000, validateStatus: () => true }),
  };
}


/** Bütçe: ortak atomik ayırma (X26). Ayrılamazsa kaynağa gidilmez. */
const butceAyir = async (o: P15PerpOrtami, simdiMs: number, agirlik: number, ne: string) => (await fapiAyir(o.redis, simdiMs, agirlik, P15_FAPI_TAVANI, `p15-${ne}`)).tamam;

type FiyatTablosu = { alindiMs: number; fiyatlar: Record<string, PerpFiyati> };
const surecFiyat = new WeakMap<P15PerpOrtami, { tablo: FiyatTablosu | null; ucus: Promise<FiyatTablosu | null> | null }>();

function fiyatTablosu(data: unknown, alindiMs: number): FiyatTablosu | null {
  if (!Array.isArray(data)) return null;
  const fiyatlar: Record<string, PerpFiyati> = {};
  for (const r of data as Array<Record<string, unknown>>) {
    const fiyat = Number(r?.price), zamanMs = Number(r?.time);
    if (typeof r?.symbol === 'string' && fiyat > 0 && Number.isFinite(fiyat) && Number.isSafeInteger(zamanMs) && zamanMs > 0) fiyatlar[r.symbol] = { fiyat, zamanMs };
  }
  return Object.keys(fiyatlar).length ? { alindiMs, fiyatlar } : null;
}

/**
 * Ortak bellekteki tablo, `P15_FIYAT_MEMO_MS`ten gençse. `ileriPayMs`: kilit beklerken başka sürecin bizden SONRA
 * aldığı tablo da tazedir (alındığı an isteğimizden ileri olabilir); ilk okumada 0 (ileri tarihli tablo kabul edilmez).
 */
async function ortakTablo(o: P15PerpOrtami, simdiMs: number, ileriPayMs: number): Promise<FiyatTablosu | null> {
  try {
    const ham = await o.redis.get(P15_FIYAT_ANAHTARI);
    const t = ham ? (JSON.parse(ham) as FiyatTablosu) : null;
    if (t && simdiMs - t.alindiMs < P15_FIYAT_MEMO_MS && t.alindiMs - simdiMs <= ileriPayMs) return t;
  } catch (err) {
    logger.warn('sk.train.p15_perp_memo_read_failed', { err: String(err) });
  }
  return null;
}

/** Kilit sahibi: bütçe ayır → tek istek → sayaç düzelt → ortak belleğe yaz. */
async function kaynaktanTablo(o: P15PerpOrtami, simdiMs: number, s: { tablo: FiyatTablosu | null }): Promise<FiyatTablosu | null> {
  if (!(await butceAyir(o, simdiMs, PERP_FIYAT_AGIRLIGI, 'fiyat'))) return null;
  let cevap: { status: number; headers: unknown; data: unknown };
  try {
    cevap = await o.getir(PERP_FIYAT_URL, {});
  } catch (err) {
    logger.warn('sk.train.p15_perp_price_failed', { error: String((err as Error)?.message ?? err) });
    return null;
  }
  await fapiCevapYaz(o.redis, simdiMs, cevap, 'p15-fiyat');
  if (cevap.status !== 200) return null;
  const t = fiyatTablosu(cevap.data, simdiMs);
  if (!t) return null;
  try {
    await o.redis.set(P15_FIYAT_ANAHTARI, JSON.stringify(t), { PX: P15_FIYAT_MEMO_MS });
  } catch (err) {
    logger.warn('sk.train.p15_perp_memo_write_failed', { err: String(err) });
  }
  return (s.tablo = t);
}

/** Bütün perp son işlem fiyatları (tek istek, 1 sn ortak bellek). Okunamaz / bütçe dolu → null. */
export async function perpSonFiyatlari(simdiMs: number, o: P15PerpOrtami = varsayilanOrtam()): Promise<FiyatTablosu | null> {
  const s = surecFiyat.get(o) ?? { tablo: null, ucus: null };
  surecFiyat.set(o, s);
  if (s.tablo && simdiMs - s.tablo.alindiMs < P15_FIYAT_MEMO_MS && simdiMs >= s.tablo.alindiMs) return s.tablo;
  if (s.ucus) return s.ucus;
  s.ucus = (async () => {
    try {
      const ortak = await ortakTablo(o, simdiMs, 0);
      if (ortak) return (s.tablo = ortak);
      // X26 · N3: süreçler arası tek uçuş — kilidi alamayan kaynağa gitmez, kilit sahibinin yazacağı belleği bekler.
      const jeton = `${process.pid}:${simdiMs}:${Math.random()}`;
      let kilitli = true;
      try {
        kilitli = (await o.redis.set(P15_FIYAT_KILIDI, jeton, { NX: true, PX: P15_KILIT_MS })) === 'OK';
      } catch (err) {
        logger.warn('sk.train.p15_perp_lock_failed', { err: String(err) }); // Redis yoksa süreç içi tek uçuş yeter
      }
      if (!kilitli) {
        const uyu = o.uyu ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
        for (let i = 0; i < P15_KILIT_BEKLE_DENEME; i++) {
          await uyu(P15_KILIT_BEKLE_ADIM_MS);
          const t = await ortakTablo(o, simdiMs, P15_KILIT_MS);
          if (t) return (s.tablo = t);
        }
        logger.warn('sk.train.p15_perp_lock_wait_timeout', { bekleMs: P15_KILIT_BEKLE_DENEME * P15_KILIT_BEKLE_ADIM_MS });
        return null;
      }
      try {
        return await kaynaktanTablo(o, simdiMs, s);
      } finally {
        try {
          await o.redis.eval(P15_KILIT_BIRAK_LUA, { keys: [P15_FIYAT_KILIDI], arguments: [jeton] });
        } catch (err) {
          logger.warn('sk.train.p15_perp_unlock_failed', { err: String(err) });
        }
      }
    } finally {
      s.ucus = null;
    }
  })();
  return s.ucus;
}

/** Bir sembolün perp son işlem fiyatı (ortak bellekten). */
export async function perpSonIslemFiyati(sembol: string, simdiMs: number, o: P15PerpOrtami = varsayilanOrtam()): Promise<PerpFiyati | null> {
  return (await perpSonFiyatlari(simdiMs, o))?.fiyatlar[sembol] ?? null;
}

const surecTaker = new WeakMap<P15PerpOrtami, Map<string, { anMs: number; p: Promise<TakerPayi | null> }>>();

/** Kırılım/açık mumun alıcı taker payı (`klines?limit=1`), 3 sn ortak bellek + bütçe. Okunamaz → null («—»). */
export async function perpTakerPayiBellekli(sembol: string, aralik: string, acilisMs: number, simdiMs: number, o: P15PerpOrtami = varsayilanOrtam()): Promise<TakerPayi | null> {
  const anahtar = p15TakerAnahtari(sembol, aralik, acilisMs);
  const surec = surecTaker.get(o) ?? new Map();
  surecTaker.set(o, surec);
  const m = surec.get(anahtar);
  if (m && simdiMs - m.anMs < P15_TAKER_MEMO_MS && simdiMs >= m.anMs) return m.p;
  const p = (async (): Promise<TakerPayi | null> => {
    try {
      const ham = await o.redis.get(anahtar);
      if (ham) {
        const t = JSON.parse(ham) as { anMs: number; pay: TakerPayi | null };
        if (simdiMs - t.anMs < P15_TAKER_MEMO_MS && simdiMs >= t.anMs) return t.pay;
      }
    } catch (err) {
      logger.warn('sk.train.p15_taker_memo_read_failed', { err: String(err) });
    }
    if (!(await butceAyir(o, simdiMs, PERP_KLINES_AGIRLIGI, 'taker'))) return null;
    let cevap: { status: number; headers: unknown; data: unknown };
    try {
      cevap = await o.getir(PERP_KLINES_URL, { symbol: sembol, interval: aralik, startTime: acilisMs, limit: 1 });
    } catch (err) {
      logger.warn('sk.train.perp_taker_failed', { sembol, aralik, acilisMs, error: String((err as Error)?.message ?? err) });
      return null;
    }
    await fapiCevapYaz(o.redis, simdiMs, cevap, 'p15-taker');
    const pay = cevap.status === 200 && Array.isArray(cevap.data) ? takerPayiSatiri(cevap.data[0], acilisMs) : null;
    try {
      await o.redis.set(anahtar, JSON.stringify({ anMs: simdiMs, pay }), { PX: P15_TAKER_MEMO_MS });
    } catch (err) {
      logger.warn('sk.train.p15_taker_memo_write_failed', { err: String(err) });
    }
    return pay;
  })();
  surec.set(anahtar, { anMs: simdiMs, p });
  for (const [k, v] of surec) if (simdiMs - v.anMs > 60_000) surec.delete(k);
  return p;
}

let varsayilan: P15PerpOrtami | null = null;
function varsayilanOrtam(): P15PerpOrtami {
  return (varsayilan ??= varsayilanP15PerpOrtami());
}

/**
 * TRAIN · MUM HATTI (TS-1, 2026-10-02) — TRAIN-MIMARI-NOTU §3.6 · §3.7 ·
 * DERSLER KARAR 5 + 33 (eski §9 D7).
 *
 * Oyuncu yokken açık turu SUNUCU yürütür; sonuç yalnız KAPANMIŞ gerçek
 * mumdan. Kline WS eklenmez (`binance.service.ts` paylaşılan dosya); worker
 * her aralık sınırından `MUM_GECIKME_MS` sonra kapanmış mumu Binance'in
 * geçmiş kaydından (REST klines, `startTime`) alır.
 *
 * ⚠ `klines.service.ts › getKlines` BURADA KULLANILMAZ: önbellek anahtarı
 *   (sembol, aralık, limit) ve TTL aralığın yarısı → önbellekteki cevabın son
 *   mumu, önbelleğe yazıldığı an AÇIK olan mumdur; okunduğu an `closeTime`ı
 *   geçmiş olabilir ve yarım OHLC "kapanmış" sanılırdı (kapanmamış mum karar
 *   verirdi). Ayrıca `startTime` almaz (geri dolum ister). Kaynak aynıdır
 *   (`KLINES_KAYNAK_URL`, anahtarsız public uç); burada önbelleksiz okunur,
 *   kapanmışlık İSTEK anına göre süzülür.
 *
 * GERİ DOLUM (KARAR 33): mum gelmezse tur BEKLER; bağlantı dönünce kaçan
 * kapanmış mumlar aynı borsanın geçmiş kaydından SIRAYLA (boşluk atlanmaz)
 * işlenir. Kaynak bir mumu veremezse aynı mum için `GERI_DOLUM_DENEME`
 * deneme, aralarında `denemeAraligiMs(aralik)`; hepsi düşerse o mumu bekleyen
 * turlar VOID (kayıt kalır, ödül/seri yok, zil). Tahmini mum, ara değer,
 * sessiz sabit fiyat, replay YOK.
 *
 * Sabitler (kaynak izi kodları kuraldan türedi — `kayit.json` › kod_kurali;
 * kayıt satırları TS-3'ün dosyasına devredildi, metin `DURUM.md` TS-1):
 *   `MUM_GECIKME_MS` SZ1YFECZ · `GERI_DOLUM_DENEME` + `denemeAraligiMs`
 *   SZ1ZSKQ8 — ölçüm DURUM'da (2026-10-02, data-api.binance.vision).
 */
import axios from 'axios';

import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';
import { fapiAyir, fapiCevapYaz, type FapiRedisi } from '../market/fapi.butce';
import { P18_SPOT_TAVANI, SPOT_KLINES_AGIRLIGI, SPOT_TRAIN_TAVANI, spotAyir, spotCevapYaz } from '../market/spot.butce';
import { KLINES_KAYNAK_URL, type Mum } from '../market/klines.service';
import { markKlinesAgirligi } from '../market/mark-klines.service';
import { BINANCE_AJANI } from './binance.ajani';
import { KLINE_ARALIK_MS, KLINE_LIMIT_UST, type KlineAraligi } from '../market/klines.schema';
import { TAZE_MS } from '../sk-onboarding/strike.fiyat';

/** Aralık sınırından sonra bekleme (§3.6 "+5 sn"; ölçüm: kapanan mum sınırdan ≤ 0,3 sn sonra kesin). Kaynak izi SZ1YFECZ. */
export const MUM_GECIKME_MS = 5_000;
/** Aynı eksik mum için deneme sayısı; sonra VOID (TS-1 · KARAR 33). Kaynak izi SZ1ZSKQ8. */
export const GERI_DOLUM_DENEME = 3;
/** Tek istek tavanı (ölçülen p95 ≪ bu; `klines.service.ts` ile aynı). */
export const ISTEK_ZAMAN_ASIMI_MS = 10_000;
/** Bir tikte bir grup için en çok sayfa (1000 mum/sayfa). Kalan bir sonraki tikte — eksik SAYILMAZ. */
export const TIK_BASI_SAYFA = 5;
export const VOID_NEDENI = 'market-data-unavailable';

/**
 * ÖRNEK AKIŞLI tur aralığı (TS-1b · B8; TS-2a `TP_SL_IZLEME_ARALIGI`): tur
 * mumla değil gerçek fiyat ÖRNEKLERİYLE beslenir (`OrnekHatti` aşağıda).
 * Binance'ten 1s mum İSTENMEZ; `aralikMs` 1 sn döner ki tur açılışı ve imleç
 * aynı yoldan geçsin.
 */
export const ORNEK_ARALIGI = '1s';
export const ornekAraligiMi = (aralik: string): boolean => aralik === ORNEK_ARALIGI;

export const aralikMs = (aralik: string): number | null =>
  ornekAraligiMi(aralik) ? 1_000 : Object.prototype.hasOwnProperty.call(KLINE_ARALIK_MS, aralik) ? KLINE_ARALIK_MS[aralik as KlineAraligi] : null;

function iv(aralik: string): number {
  const ms = aralikMs(aralik);
  if (ms === null) throw new RangeError(`train: mum aralığı değil: ${aralik}`);
  return ms;
}

/**
 * Denemeler arası bekleme = aralığın kendisi (Kaynak izi SZ1ZSKQ8): her yeni
 * mum sınırı doğal bir yeniden deneme anıdır ve tek istek kaçan bütün
 * mumları birlikte ister. Süre tavanı ⇒ eksik mumun beklenen anından
 * itibaren (GERI_DOLUM_DENEME − 1) × aralık; 15m'de 30 dk.
 */
export const denemeAraligiMs = (aralik: string): number => (ornekAraligiMi(aralik) ? ORNEK_DENEME_ARALIGI_MS : iv(aralik));

/** `simdi`de güvenle okunabilen SON kapanmış mumun açılışı (sınır + gecikme geçmiş olmalı). */
export function sonHazirMumMs(aralik: string, simdiMs: number): number {
  const ms = iv(aralik);
  return Math.floor((simdiMs - MUM_GECIKME_MS) / ms) * ms - ms;
}

/**
 * 4a S-TRAIN-UYKU: uykudaki turun imleci DB'de durur (hat yazmaz); okunduğu yerde hattın o an ulaşacağı yere — son
 * hazır muma — taşınır. Aradaki mumlar uykudaki turu değiştirmezdi (`TrainKalibi.uykuda`), atlama tek adımdır ve
 * sonraki mum yine `imleç + aralık`tır (kalıbın süreklilik kuralı gevşemez). İmleçsiz tur atlamaz.
 */
export function uyananImlec(aralik: string, imlec: number | null, simdiMs: number): number | null {
  return imlec === null ? null : Math.max(imlec, sonHazirMumMs(aralik, simdiMs));
}

/** Turun ilk mumu: açılış anını İÇEREN mum (kalıp giriş anını `dolumlar[0].zamanMs`ten bilir). */
export function ilkMumMs(aralik: string, acilisAniMs: number): number {
  const ms = iv(aralik);
  return Math.floor(acilisAniMs / ms) * ms;
}

/** Kaynak: `startTime`dan itibaren en çok `limit` mum. Cevap yok/bozuk → null (boş dizi başarının şekli değildir). */
export interface MumKaynagi {
  getir(sembol: string, aralik: string, baslangicMs: number, limit: number): Promise<Mum[] | null>;
}

const sayi = (v: unknown): number => (typeof v === 'number' ? v : Number(v));

/** Binance satırı → Mum; biçim bozuksa ya da `closeTime ≠ openTime + aralık − 1` ise null. */
export function binanceSatiri(satir: unknown, aralik: string): Mum | null {
  if (!Array.isArray(satir) || satir.length < 7) return null;
  const m: Mum = {
    openTime: sayi(satir[0]), open: sayi(satir[1]), high: sayi(satir[2]), low: sayi(satir[3]),
    close: sayi(satir[4]), volume: sayi(satir[5]), closeTime: sayi(satir[6]),
  };
  if (!Object.values(m).every(Number.isFinite)) return null;
  return m.closeTime === m.openTime + iv(aralik) - 1 ? m : null;
}

/**
 * X50 (DENETIM-INIS-X26 N4): USDⓈ-M (fapi) mum uçları IP bütçesinden geçer — P08 `markPriceKlines` (tavan P08) ve
 * P15 `fapi/v1/klines` (tavan P15). Ağırlık limit kademesiyle (`markKlinesAgirligi`: <100 → 1 · <500 → 2 · ≤1000 → 5);
 * ayrılamazsa (bütçe dolu ya da 429/418 beklemesi) kaynağa gidilmez → null (eksik mum, KARAR 33: dener, tavanda VOID).
 * X43 + X51 N1: spot `api/v3/klines` (data-api ya da api.binance.com — tek IP sayacı, ölçüldü) de bütçeden geçer:
 * `kapi: 'spot'` → `market/spot.butce.ts` (ağırlık 2, bekleme + 429/418 `Retry-After`). Varsayılan spot kaynak train hattının
 * tavanıyla (`SPOT_TRAIN_TAVANI`) bütçelidir; fapi çağıranlar bütçeyi açıkça verir (`kapi` yok = fapi).
 */
export interface MumButcesi {
  redis: FapiRedisi;
  saat(): number;
  tavan: number;
  ne: string;
  kapi?: 'fapi' | 'spot';
}

/** Spot bütçesi (üretim Redis'i, gerçek saat). */
export function spotMumButcesi(tavan: number, ne: string): MumButcesi {
  // #436 istisna: Binance IP bütçesi / önbellek ömrü borsanın duvar saatiyle sayılır; sunum ofseti buraya girmez (Train duvar saatinde, #436 yol 1).
  return { redis: redisClient as unknown as FapiRedisi, saat: () => Date.now(), tavan, ne, kapi: 'spot' };
}

/** Bütçe yolu: spot → `spot.butce` (sabit ağırlık 2), fapi → `fapi.butce` (limit kademesi). */
const ayirFn = (b: MumButcesi, simdiMs: number, limit: number) =>
  b.kapi === 'spot' ? spotAyir(b.redis, simdiMs, SPOT_KLINES_AGIRLIGI, b.tavan, b.ne) : fapiAyir(b.redis, simdiMs, markKlinesAgirligi(limit), b.tavan, b.ne);
const cevapFn = (b: MumButcesi, simdiMs: number, cevap: { status?: number; headers?: unknown }) =>
  b.kapi === 'spot' ? spotCevapYaz(b.redis, simdiMs, cevap, b.ne) : fapiCevapYaz(b.redis, simdiMs, cevap, b.ne);

export function binanceMumKaynagi(url: string = KLINES_KAYNAK_URL, butce: MumButcesi | null = spotMumButcesi(SPOT_TRAIN_TAVANI, 'train-klines')): MumKaynagi {
  return {
    async getir(sembol, aralik, baslangicMs, limit) {
      const simdiMs = butce?.saat() ?? 0;
      if (butce) {
        const ayir = await ayirFn(butce, simdiMs, limit);
        if (!ayir.tamam) {
          logger.warn('sk.train.klines_budget', { sembol, aralik, baslangicMs, ne: butce.ne, neden: ayir.neden });
          return null;
        }
      }
      try {
        const { data, status, headers } = await axios.get(url, {
          params: { symbol: sembol, interval: aralik, startTime: baslangicMs, limit },
          headers: { 'User-Agent': 'CryptoHighway-Server/Train' },
          timeout: ISTEK_ZAMAN_ASIMI_MS,
          httpsAgent: BINANCE_AJANI, // P09 tur hızı: açık bağlantı (yeni TLS ≈ 2,3–3,1 sn, açıkta ≈ 0,27 sn — ölçüldü)
        });
        if (butce) await cevapFn(butce, simdiMs, { status, headers });
        if (!Array.isArray(data)) return null;
        const mumlar = data.map((s) => binanceSatiri(s, aralik));
        return mumlar.every((m): m is Mum => m !== null) ? mumlar : null;
      } catch (error) {
        const cevap = (error as { response?: { status?: number; headers?: unknown } })?.response;
        if (butce && cevap) await cevapFn(butce, simdiMs, cevap);
        logger.warn('sk.train.klines_failed', { sembol, aralik, baslangicMs, error: String((error as Error)?.message ?? error) });
        return null;
      }
    },
  };
}

export interface KapanmisMumlar {
  /** `baslangicMs`ten başlayan, boşluksuz, kapanmış mumlar (eskiden yeniye). */
  mumlar: Mum[];
  /** Kaynağın veremediği ilk mum (ağ hatası, bozuk gövde, borsa kaydında boşluk); yoksa null. */
  eksikMs: number | null;
}

/**
 * [baslangic, sonHazir] aralığının kapanmış mumlarını SIRAYLA al. Kapanmışlık
 * `simdiMs`e göre: `closeTime < simdi` olmayan mum hiç dönmez. Bir mum eksikse
 * ondan sonrası verilmez (sırayla işlenir, boşluk atlanmaz).
 */
export async function kapanmisMumlar(
  kaynak: MumKaynagi, sembol: string, aralik: string, baslangicMs: number, sonHazirMs: number, simdiMs: number,
): Promise<KapanmisMumlar> {
  const ms = iv(aralik);
  const mumlar: Mum[] = [];
  let imlec = baslangicMs;
  for (let sayfa = 0; sayfa < TIK_BASI_SAYFA && imlec <= sonHazirMs; sayfa++) {
    const istenen = Math.min(KLINE_LIMIT_UST, Math.floor((sonHazirMs - imlec) / ms) + 1);
    const gelen = await kaynak.getir(sembol, aralik, imlec, istenen);
    if (!gelen) return { mumlar, eksikMs: imlec };
    const tekil = new Map<number, Mum>();
    for (const m of gelen) {
      if (m.openTime >= imlec && m.openTime <= sonHazirMs && m.closeTime < simdiMs && !tekil.has(m.openTime)) tekil.set(m.openTime, m);
    }
    const sirali = [...tekil.values()].sort((a, b) => a.openTime - b.openTime);
    let alinan = 0;
    for (const m of sirali) {
      if (m.openTime !== imlec) return { mumlar, eksikMs: imlec }; // borsa kaydında boşluk: atlanmaz
      mumlar.push(m);
      imlec += ms;
      alinan += 1;
    }
    if (alinan < istenen) return { mumlar, eksikMs: imlec };
  }
  return { mumlar, eksikMs: null };
}

/**
 * Kalıp bağlamı (TS-1b · B5): `simdi`de güvenle okunabilen SON `n` kapanmış
 * mum (eskiden yeniye). ÖNBELLEKSİZ ve sınır + `MUM_GECIKME_MS` hizalı: en
 * yeni mum `sonHazirMumMs`tir — sınırdan 4,999 sn sonra hâlâ bir önceki mum,
 * 5 sn sonra yeni kapanan mum (P04'ün 150 sn'lik önbelleği gibi yarım/bayat
 * pencere yok). Kaynak `n` mumu boşluksuz veremezse null (kısa pencere
 * uydurulmaz; çağıran OFFLINE der). P01 500×15m · P02 120×15m · P08 60×1h.
 */
export async function sonKapanmisMumlar(
  sembol: string, aralik: string, n: number, simdiMs: number, kaynak: MumKaynagi = binanceMumKaynagi(),
): Promise<Mum[] | null> {
  if (!Number.isInteger(n) || n < 1 || n > TIK_BASI_SAYFA * KLINE_LIMIT_UST) throw new RangeError(`train: mum sayısı ${n}`);
  const ms = iv(aralik);
  const son = sonHazirMumMs(aralik, simdiMs);
  const r = await kapanmisMumlar(kaynak, sembol, aralik, son - (n - 1) * ms, son, simdiMs);
  return r.eksikMs === null && r.mumlar.length === n ? r.mumlar : null;
}

/**
 * X22 (N3) · X49 · kısa geçmişli sembol: son `enFazla` kapanmış mum; borsada o kadar geçmiş yoksa listelemeden bu yana
 * olanların HEPSİ. TEK istek (X49; X22'de en kötü 3'tü): pencere başından tek sayfa (`enFazla` ≤ `KLINE_LIMIT_UST`).
 * Binance `startTime` → ilk VAR OLAN mum (listeleme); ilk mumdan son hazır muma dek boşluksuz olmalı. İlk mum pencere
 * başındaysa tam pencere (`sonKapanmisMumlar` ile aynı mumlar). Arada boşluk, ağ hatası, hiç mum yok ya da son hazır mum
 * yok → null (pencere uydurulmaz, OFFLINE). Kaç gün yettiğine çağıran karar verir (X49: P14 409 ayrıntısına GERÇEK gün
 * sayısını yazar). Pencere başında borsa kesintisi olan eski sembol de kısa pencereye düşer: kalan mumlar gerçek ve boşluksuz.
 */
export async function sonKapanmisMumlarEnFazla(
  sembol: string, aralik: string, enFazla: number, simdiMs: number, kaynak: MumKaynagi = binanceMumKaynagi(),
): Promise<Mum[] | null> {
  if (!Number.isInteger(enFazla) || enFazla < 1 || enFazla > KLINE_LIMIT_UST) throw new RangeError(`train: mum sayısı ${enFazla}`);
  const ms = iv(aralik);
  const son = sonHazirMumMs(aralik, simdiMs);
  const bas = son - (enFazla - 1) * ms;
  const gelen = await kaynak.getir(sembol, aralik, bas, enFazla);
  if (!gelen) return null;
  const tekil = new Map<number, Mum>();
  for (const m of gelen) if (m.openTime >= bas && m.openTime <= son && m.closeTime < simdiMs && !tekil.has(m.openTime)) tekil.set(m.openTime, m);
  const sirali = [...tekil.values()].sort((a, b) => a.openTime - b.openTime);
  if (sirali.length === 0 || (sirali[0]!.openTime - bas) % ms !== 0) return null;
  for (let i = 1; i < sirali.length; i++) if (sirali[i]!.openTime - sirali[i - 1]!.openTime !== ms) return null; // boşluk atlanmaz
  return sirali[sirali.length - 1]!.openTime === son ? sirali : null;
}

// ─── FİYAT ÖRNEKLERİ + İŞLEM KAYDI (TS-1b · B8; TS-2a arayüzü) ───────────────

export type OrnekKaynagi = 'canli-1s' | 'gecmis-aggTrades';
/**
 * Gerçek fiyat örneği (TS-2a `tp-sl-tur.ts › FiyatOrnegi` ile AYNI biçim):
 * kalıba `Mum[]` yuvasından NOKTA olarak girer (açılış = kapanış = örnek anı,
 * OHLC = fiyat). `sira` aynı ms'deki gerçek sıra (aggTrade kimliği `a`; canlı
 * örnekte yazım anı). `volume`: canlıda 0, aggTrade'de adet.
 */
export interface FiyatOrnegi extends Mum {
  ornek: OrnekKaynagi;
  sira: number;
  /** Dolum kaynağı adı (TEK biçim): `canli-1s` · `gecmis-aggTrades:<a>` (P06'nın `aggTrade:<id>`i `kaynakBicimi` ile buna iner). */
  kaynak: string;
}

/**
 * Kaynak adını tek biçime indir: P06 (`zamana-yayma.ts › fiyatOrnegi`)
 * `aggTrade:<id>`, P01/P05 `gecmis-aggTrades:<a>` yazıyordu → DB'ye yalnız
 * `gecmis-aggTrades:<a>` gider. Öteki adlar aynen.
 */
export function kaynakBicimi(kaynak: string): string {
  const m = /^aggTrade:(\d+)$/.exec(kaynak);
  return m ? `gecmis-aggTrades:${m[1]}` : kaynak;
}

export function ornekMi(m: Mum): m is FiyatOrnegi {
  const o = (m as Partial<FiyatOrnegi>).ornek;
  return o === 'canli-1s' || o === 'gecmis-aggTrades';
}

const nokta = (zamanMs: number, fiyat: number, ornek: OrnekKaynagi, sira: number, adet: number): FiyatOrnegi => ({
  openTime: zamanMs, closeTime: zamanMs, open: fiyat, high: fiyat, low: fiyat, close: fiyat, volume: adet, ornek, sira,
  kaynak: ornek === 'canli-1s' ? 'canli-1s' : `gecmis-aggTrades:${sira}`,
});

/** `market:ticks:<TABAN>:1s` üyesi (yazım anı, son işlem fiyatı). */
export const canliOrnegi = (zamanMs: number, fiyat: number): FiyatOrnegi => nokta(zamanMs, fiyat, 'canli-1s', zamanMs, 0);

/** Binance `GET /api/v3/aggTrades` satırı ({a, p, q, T}); bozuksa null. */
export function aggTradeOrnegi(r: unknown): FiyatOrnegi | null {
  const x = r as { a?: unknown; p?: unknown; q?: unknown; T?: unknown } | null;
  if (!x || typeof x !== 'object') return null;
  const a = Number(x.a), p = Number(x.p), q = Number(x.q), T = Number(x.T);
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(T) || !(p > 0) || !Number.isFinite(p) || !(q >= 0) || !Number.isFinite(q)) return null;
  return nokta(T, p, 'gecmis-aggTrades', a, q);
}

/** Kanıt sırası (TS-2a `kanitSirala` ile aynı): zaman; aynı ms'de örnekler `sira`yla; örnek mumdan önce. */
export function kanitSirasi(a: Mum, b: Mum): number {
  if (a.openTime !== b.openTime) return a.openTime - b.openTime;
  if (ornekMi(a) && ornekMi(b)) return a.sira - b.sira;
  return ornekMi(a) ? -1 : ornekMi(b) ? 1 : 0;
}

export const AGG_TRADES_KAYNAK_URL = 'https://data-api.binance.vision/api/v3/aggTrades';
export const AGG_SAYFA = 1000;
/** Binance: `startTime`–`endTime` farkı 1 saatten KISA olmalı. */
export const AGG_PENCERE_MS = 3_600_000 - 1;
/** Mum içi sıra için tek mumda en çok sayfa (30.000 işlem). Ölçüm 2026-10-02: BTC ≈ 487 işlem/dk → 1m mum 1 sayfa, 15m ≈ 8. Kaynak izi SZ1ZSKQ8. */
export const ISLEM_KAYDI_SAYFA_TAVANI = 30;

export interface IslemKaydi {
  /** [basMs, tamamMs] içindeki BÜTÜN işlemler, gerçek sırayla. */
  ornekler: FiyatOrnegi[];
  /** Kayıt bu ana dek (dahil) eksiksiz. Sayfa tavanına takılınca `sonMs`ten küçüktür (aynı ms bölünmez). */
  tamamMs: number;
  sayfa: number;
}

export interface IslemKaydiKaynagi {
  /** [basMs, sonMs] gerçek işlemleri, en çok `sayfaTavani` istekte. Ağ hatası / bozuk gövde → null (boş dizi = o aralıkta işlem YOK). */
  getir(sembol: string, basMs: number, sonMs: number, sayfaTavani: number): Promise<IslemKaydi | null>;
}

/** Tek aggTrades isteği: gövde (dizi beklenir) ya da hata. */
export type AggIstegi = (params: Record<string, string | number>) => Promise<unknown>;

/** aggTrades ağırlığı (ölçüldü 2026-10-02, aşağıdaki not). */
export const AGG_TRADES_AGIRLIGI = 4;

/**
 * X52 (DENETIM-INIS-X43 N2): her sayfa ORTAK spot kapısından (train hattı tavanı) ayırır; ayrılamazsa (bütçe ya da
 * `market:spot:bekle`) istek atılmaz → hata (`binanceIslemKaydi` null döner, eski ağ hatası sözleşmesi). Cevap başlığı ve
 * 429/418 `Retry-After` ortak sayaca/beklemeye yazılır.
 */
export function axiosAggIstegi(url: string = AGG_TRADES_KAYNAK_URL, butce: MumButcesi | null = spotMumButcesi(SPOT_TRAIN_TAVANI, 'aggTrades')): AggIstegi {
  return async (params) => {
    const simdiMs = butce?.saat() ?? 0;
    if (butce) {
      const ayir = await spotAyir(butce.redis, simdiMs, AGG_TRADES_AGIRLIGI, butce.tavan, butce.ne);
      if (!ayir.tamam) throw new Error(`spot budget: ${ayir.neden}`);
    }
    try {
      const { data, status, headers } = await axios.get(url, { params, headers: { 'User-Agent': 'CryptoHighway-Server/Train' }, timeout: ISTEK_ZAMAN_ASIMI_MS, httpsAgent: BINANCE_AJANI });
      if (butce) await spotCevapYaz(butce.redis, simdiMs, { status, headers }, butce.ne);
      return data;
    } catch (error) {
      const cevap = (error as { response?: { status?: number; headers?: unknown } })?.response;
      if (butce && cevap) await spotCevapYaz(butce.redis, simdiMs, cevap, butce.ne);
      throw error;
    }
  };
}

/**
 * Binance aggTrades — anahtarsız, geçmiş kalıcı (ölçüm 2026-10-02: 2024-10-01
 * dakikası da dönüyor; istek ağırlığı 4; p50 274 ms, p95 344 ms, n = 30).
 * İlk sayfa zaman penceresiyle (≤ 1 saat), dolu sayfadan sonra `fromId`
 * ile devam. Dolu sayfanın SON ms'i bir sonraki sayfaya bırakılır: aynı ms'de
 * 19'a kadar işlem ölçüldü, bölünen ms kalıba yarım gitmesin.
 */
export function binanceIslemKaydi(istek: AggIstegi = axiosAggIstegi(), sayfaBoyu: number = AGG_SAYFA): IslemKaydiKaynagi {
  return {
    async getir(sembol, basMs, sonMs, sayfaTavani) {
      const ornekler: FiyatOrnegi[] = [];
      let tamam = basMs - 1;
      let sonA: number | null = null;
      let sayfa = 0;
      try {
        while (sayfa < sayfaTavani && tamam < sonMs) {
          const pencereSonu = Math.min(sonMs, tamam + 1 + AGG_PENCERE_MS);
          const params: Record<string, string | number> =
            sonA === null ? { symbol: sembol, startTime: tamam + 1, endTime: pencereSonu, limit: sayfaBoyu } : { symbol: sembol, fromId: sonA + 1, limit: sayfaBoyu };
          const govde = await istek(params);
          sayfa += 1;
          if (!Array.isArray(govde)) return null;
          const satirlar = govde.map(aggTradeOrnegi);
          if (satirlar.some((x) => x === null)) return null;
          const s = satirlar as FiyatOrnegi[];
          for (let i = 1; i < s.length; i++) if (!(s[i]!.sira > s[i - 1]!.sira) || s[i]!.openTime < s[i - 1]!.openTime) return null; // sırasız gövde
          const icerde = s.filter((x) => x.openTime > tamam && x.openTime <= sonMs);
          const sinirAsildi = s.some((x) => x.openTime > (sonA === null ? pencereSonu : sonMs));
          if (s.length < sayfaBoyu || sinirAsildi) {
            // Pencere (zaman kipi) ya da sonMs (fromId kipi) tamamen okundu.
            ornekler.push(...icerde.filter((x) => x.openTime <= (sonA === null ? pencereSonu : sonMs)));
            tamam = sonA === null ? pencereSonu : sonMs;
            sonA = null;
            continue;
          }
          const sonT = s[s.length - 1]!.openTime;
          const alinan = icerde.filter((x) => x.openTime < sonT);
          if (alinan.length === 0) return null; // tek ms'de ≥ 1000 işlem: ölçülemedi (ölçülen en çok 19)
          ornekler.push(...alinan);
          tamam = sonT - 1;
          sonA = alinan[alinan.length - 1]!.sira;
        }
        return { ornekler, tamamMs: Math.min(tamam, sonMs), sayfa };
      } catch (error) {
        logger.warn('sk.train.aggtrades_failed', { sembol, basMs, sonMs, error: String((error as Error)?.message ?? error) });
        return null;
      }
    },
  };
}

/**
 * S-P17-M2 (OLCUM-P17-YUK-2026-11-06 · orkestra 11-06 KARAR · P17-PLAN §8 X11): turlar arası işlem kaydı önbelleği.
 * Aynı sembolün aynı penceresini isteyen N tur (oynak dakikada fiyat birçok bölgeden aynı anda geçer) tek
 * `getir` paylaşır — ölçüm: N = 50, en ağır dakikada önbelleksiz ağırlık bütçenin %60'ı, önbellekle %1,2.
 * Davranış diff 0 kuralları:
 *  · yalnız kaynağın TAM dediği sonuç tutulur (`tamamMs ≥ sonMs`); null (ağ) ve eksik (`tamamMs < sonMs`: sayfa
 *    tavanı ya da pencere bitmedi) sonuç TUTULMAZ → çağıran her seferinde kaynağa gider (deneme sayacı aynı işler)
 *  · SINIR (S-P17-M2 iniş denetimi): kaynak «borsa son işlemleri henüz yayımlamadı»yı göremez — 1000'den kısa
 *    sayfayı pencerenin sonu sayar (`binanceIslemKaydi`). Mum kapanışından `MUM_GECIKME_MS` (5 sn) sonra kayıt
 *    hâlâ eksikse sonuç TAM görünür; önbelleksiz hâlde de ilk tur aynı eksik kaydı alırdı, önbellek onu ömrü
 *    (5 dk) boyunca aynı pencereyi isteyen öteki turlara da verir. Yani önbellek bu riski yaratmaz, yayar.
 *  · istenen `sayfaTavani` tutulan sonucun sayfa sayısından küçükse önbellek atlanır (kaynak o tavanda eksik dönerdi)
 *  · aynı anda süren istek paylaşılır (aynı pencere için tek ağ isteği)
 *  · kısa ömür (`omurMs`) + toplam işlem tavanı (`ornekTavani`, bellek): eskiyen/aşan en eski girdi düşer
 *  · dönen dizi kopyadır (çağıranın sıralaması tutulan veriyi değiştirmez)
 */
export const ISLEM_KAYDI_ONBELLEK_OMRU_MS = 5 * 60_000;
export const ISLEM_KAYDI_ONBELLEK_ORNEK_TAVANI = 200_000;

export function onbellekliIslemKaydi(
  kaynak: IslemKaydiKaynagi,
  ayar: { omurMs?: number; ornekTavani?: number; saat?: () => number } = {},
): IslemKaydiKaynagi & { boyut(): { girdi: number; ornek: number } } {
  const omurMs = ayar.omurMs ?? ISLEM_KAYDI_ONBELLEK_OMRU_MS;
  const tavan = ayar.ornekTavani ?? ISLEM_KAYDI_ONBELLEK_ORNEK_TAVANI;
  // #436 istisna: Binance IP bütçesi / önbellek ömrü borsanın duvar saatiyle sayılır; sunum ofseti buraya girmez (Train duvar saatinde, #436 yol 1).
  const saat = ayar.saat ?? Date.now;
  const tutulan = new Map<string, { kayit: IslemKaydi; t: number }>();
  const suren = new Map<string, Promise<IslemKaydi | null>>();
  let ornek = 0;
  const dusur = (k: string) => {
    const v = tutulan.get(k);
    if (v) ornek -= v.kayit.ornekler.length;
    tutulan.delete(k);
  };
  const kopya = (k: IslemKaydi): IslemKaydi => ({ ...k, ornekler: [...k.ornekler] });
  return {
    boyut: () => ({ girdi: tutulan.size, ornek }),
    async getir(sembol, basMs, sonMs, sayfaTavani) {
      const anahtar = `${sembol}|${basMs}|${sonMs}`;
      const simdi = saat();
      for (const [k, v] of tutulan) if (simdi - v.t > omurMs) dusur(k); else break; // ekleme sırası = yaş sırası
      const v = tutulan.get(anahtar);
      if (v && v.kayit.sayfa <= sayfaTavani) return kopya(v.kayit);
      const bekleyen = suren.get(anahtar);
      if (bekleyen) {
        const r = await bekleyen;
        if (r && r.sayfa <= sayfaTavani && r.tamamMs >= sonMs) return kopya(r);
      }
      const p = kaynak.getir(sembol, basMs, sonMs, sayfaTavani);
      suren.set(anahtar, p);
      try {
        const r = await p;
        if (r && r.tamamMs >= sonMs && r.ornekler.length <= tavan) {
          dusur(anahtar);
          tutulan.set(anahtar, { kayit: r, t: saat() });
          ornek += r.ornekler.length;
          for (const k of tutulan.keys()) { if (ornek <= tavan) break; dusur(k) }
        }
        return r ? kopya(r) : r;
      } finally {
        if (suren.get(anahtar) === p) suren.delete(anahtar);
      }
    },
  };
}

// ─── S-P18-M · FARK OKUYUCU (P18-PLAN d1 E3 · §3 ders 10): kline alan 9 + ondalık dizgi + kapanmışlık süzgeci ───

/**
 * Binance kline satırının fark okuması. Ortak `Mum` / `binanceSatiri` DEĞİŞMEZ (sayıya çevirir, alan 9'u okumaz);
 * burada alanlar Binance'in verdiği ONDALIK DİZGİ olarak kalır (P18 K3 kesin eşitlik: sayıya çevirme yalnız ölçüde).
 * Binance alan sırası: 0 açılış ms · 1 o · 2 h · 3 l · 4 c · 5 hacim (taban) · 6 kapanış ms · 7 quote hacim ·
 * 8 işlem sayısı · **9 taker alış hacmi (taban)** · 10 taker alış quote · 11 kullanılmaz.
 */
export interface FarkMumu {
  acilisMs: number;
  o: string;
  h: string;
  l: string;
  c: string;
  hacim: string;
  takerAlis: string;
}

const ONDALIK_DIZGI = /^\d+(\.\d+)?$/;
const ondalikMi = (v: unknown): v is string => typeof v === 'string' && ONDALIK_DIZGI.test(v);

/** Binance satırı → FarkMumu; alan dizgi değilse, ondalık biçimde değilse ya da `kapanış ≠ açılış + aralık − 1` ise null. */
export function farkSatiri(satir: unknown, aralik: string): FarkMumu | null {
  if (!Array.isArray(satir) || satir.length < 10) return null;
  const [acilisMs, o, h, l, c, hacim, kapanisMs, , , takerAlis] = satir as unknown[];
  if (typeof acilisMs !== 'number' || !Number.isSafeInteger(acilisMs) || kapanisMs !== acilisMs + iv(aralik) - 1) return null;
  if (!ondalikMi(o) || !ondalikMi(h) || !ondalikMi(l) || !ondalikMi(c) || !ondalikMi(hacim) || !ondalikMi(takerAlis)) return null;
  return { acilisMs, o, h, l, c, hacim, takerAlis };
}

/** Ham kaynak: `startTime`dan itibaren en çok `limit` satır (oluşan mum dahil olabilir). Cevap yok/bozuk → null. */
export interface FarkKaynagi {
  getir(sembol: string, aralik: string, baslangicMs: number, limit: number): Promise<FarkMumu[] | null>;
}

/**
 * Aynı anahtarsız public uç (`KLINES_KAYNAK_URL`); `binanceMumKaynagi` ile aynı ajan ve zaman aşımı, ayrı satır okuması.
 * X51 N1: spot bütçesinden geçer (tavan `P18_SPOT_TAVANI`; bekleme ve 429/418 `Retry-After` uyulur) — ayrılamazsa null.
 */
export function binanceFarkKaynagi(url: string = KLINES_KAYNAK_URL, butce: MumButcesi | null = spotMumButcesi(P18_SPOT_TAVANI, 'p18-fark')): FarkKaynagi {
  return {
    async getir(sembol, aralik, baslangicMs, limit) {
      const simdiMs = butce?.saat() ?? 0;
      if (butce) {
        const ayir = await ayirFn(butce, simdiMs, limit);
        if (!ayir.tamam) {
          logger.warn('sk.train.fark_klines_budget', { sembol, aralik, baslangicMs, ne: butce.ne, neden: ayir.neden });
          return null;
        }
      }
      try {
        const { data, status, headers } = await axios.get(url, {
          params: { symbol: sembol, interval: aralik, startTime: baslangicMs, limit },
          headers: { 'User-Agent': 'CryptoHighway-Server/Train' },
          timeout: ISTEK_ZAMAN_ASIMI_MS,
          httpsAgent: BINANCE_AJANI,
        });
        if (butce) await cevapFn(butce, simdiMs, { status, headers });
        if (!Array.isArray(data)) return null;
        const mumlar = data.map((s) => farkSatiri(s, aralik));
        return mumlar.every((m): m is FarkMumu => m !== null) ? mumlar : null;
      } catch (error) {
        const cevap = (error as { response?: { status?: number; headers?: unknown } })?.response;
        if (butce && cevap) await cevapFn(butce, simdiMs, cevap);
        logger.warn('sk.train.fark_klines_failed', { sembol, aralik, baslangicMs, error: String((error as Error)?.message ?? error) });
        return null;
      }
    },
  };
}

/**
 * Önbellek ömrü: bir pencerenin mumları kapanıştan sonra kart KAYIT (≤ `TRY_MS` 5 dk) + çağrı (60 sn) boyunca ve
 * nöbet/piyasa tazelemesinde yeniden istenir; 20 dk bir 15m pencereyi kapanışından sonra da kapsar. Kapanmış mum
 * değişmez (yalnız TAM sonuç tutulur), ömür yalnız belleği sınırlar.
 */
export const FARK_ONBELLEK_OMRU_MS = 20 * 60_000;
/** Toplam tutulan mum tavanı (≈ 7 kısa dizgi/mum; 50 bin ≈ birkaç MB). Aşınca en eski girdi düşer. */
export const FARK_ONBELLEK_MUM_TAVANI = 50_000;
/**
 * X51 N3: kapanışından bu kadar sonra hâlâ eksik olan mum borsada KESİN yoktur (gerçek delik); o deliği taşıyan sonuç da
 * tutulur, her okumada yeniden istenmez. Sınır P18 kartının son okumasından büyüktür: pencerenin ilk dakikası W + 1 dk'da
 * kapanır, kartın son denemesi en geç W + WIN + DUE + MUM_GECIKME + TRY_MS + RETRY ≈ W + 20 dk 45 sn → kart sonucu değişmez
 * (`sk-train-fark-okuyucu` X51 N3 bu eşitsizliği `p18.json`dan denetler). Daha genç delik eskisi gibi tutulmaz.
 */
export const FARK_DELIK_KESIN_MS = 30 * 60_000;

export interface FarkOkuyucu {
  /**
   * [basMs, basMs + (n − 1)·aralık] içindeki KAPANMIŞ mumlar (eskiden yeniye, tekil). Kapanmışlık İSTEK anına göre:
   * yalnız `sonHazirMumMs(aralik, simdiMs)`e kadar (sınır + `MUM_GECIKME_MS`) — oluşan mum ve sınırdan 5 sn geçmemiş
   * mum dönmez, yarım pencere ölçülmez. Hiçbiri henüz hazır değilse `[]` (ağa gidilmez). Borsa kaydındaki delik
   * dizide EKSİK kalır (uydurulmaz; ardışıklığı ve sayıyı çağıran sınar). Ağ hatası / bozuk gövde → null.
   * Önbellek anahtarı `sembol|aralık|basMs|n`; TAM sonuç (n mumun hepsi kapanmış ve boşluksuz) tutulur. X51 N3: aralığın
   * hepsi kapanmış ve her eksik mum kapanışından `FARK_DELIK_KESIN_MS` sonra da eksikse (kesin borsa deliği) delikli sonuç da tutulur.
   */
  oku(sembol: string, aralik: string, basMs: number, n: number, simdiMs: number): Promise<FarkMumu[] | null>;
  boyut(): { girdi: number; mum: number };
}

/** X51 N3: aralığın hepsi kapanmış ve en yeni eksik mum bile kapanışından `FARK_DELIK_KESIN_MS` geçmiş mi (kesin borsa deliği). */
function delikKesin(var_: ReadonlyMap<number, unknown>, basMs: number, n: number, ms: number, son: number, simdiMs: number): boolean {
  if (son !== basMs + (n - 1) * ms) return false;
  for (let t = son; t >= basMs; t -= ms) if (!var_.has(t)) return t + ms + FARK_DELIK_KESIN_MS <= simdiMs;
  return true;
}

export function farkOkuyucu(
  kaynak: FarkKaynagi = binanceFarkKaynagi(),
  ayar: { omurMs?: number; mumTavani?: number; saat?: () => number } = {},
): FarkOkuyucu {
  const omurMs = ayar.omurMs ?? FARK_ONBELLEK_OMRU_MS;
  const tavan = ayar.mumTavani ?? FARK_ONBELLEK_MUM_TAVANI;
  // #436 istisna: Binance IP bütçesi / önbellek ömrü borsanın duvar saatiyle sayılır; sunum ofseti buraya girmez (Train duvar saatinde, #436 yol 1).
  const saat = ayar.saat ?? Date.now;
  const tutulan = new Map<string, { mumlar: FarkMumu[]; t: number }>();
  const suren = new Map<string, Promise<FarkMumu[] | null>>();
  let mum = 0;
  const dusur = (k: string) => {
    const v = tutulan.get(k);
    if (v) mum -= v.mumlar.length;
    tutulan.delete(k);
  };
  const kopya = (a: readonly FarkMumu[]): FarkMumu[] => a.map((m) => ({ ...m }));
  return {
    boyut: () => ({ girdi: tutulan.size, mum }),
    async oku(sembol, aralik, basMs, n, simdiMs) {
      const ms = iv(aralik);
      if (!Number.isInteger(n) || n < 1 || n > KLINE_LIMIT_UST) throw new RangeError(`train: fark mum sayısı ${n}`);
      if (!Number.isSafeInteger(basMs) || basMs % ms !== 0) throw new RangeError(`train: fark penceresi hizasız ${basMs}`);
      const anahtar = `${sembol}|${aralik}|${basMs}|${n}`;
      const t0 = saat();
      for (const [k, v] of tutulan) if (t0 - v.t > omurMs) dusur(k); else break; // ekleme sırası = yaş sırası
      const v = tutulan.get(anahtar);
      if (v) return kopya(v.mumlar);
      const son = Math.min(basMs + (n - 1) * ms, sonHazirMumMs(aralik, simdiMs));
      if (son < basMs) return [];
      const limit = Math.floor((son - basMs) / ms) + 1;
      const istek = `${anahtar}|${limit}`;
      let p = suren.get(istek);
      if (!p) {
        const yeni = kaynak.getir(sembol, aralik, basMs, limit);
        suren.set(istek, yeni);
        void yeni.finally(() => { if (suren.get(istek) === yeni) suren.delete(istek) }).catch(() => undefined);
        p = yeni;
      }
      const gelen = await p;
      if (!gelen) return null;
      const tekil = new Map<number, FarkMumu>();
      for (const m of gelen) if (m.acilisMs >= basMs && m.acilisMs <= son && (m.acilisMs - basMs) % ms === 0 && !tekil.has(m.acilisMs)) tekil.set(m.acilisMs, m);
      const sirali = [...tekil.values()].sort((a, b) => a.acilisMs - b.acilisMs);
      if ((sirali.length === n || delikKesin(tekil, basMs, n, ms, son, simdiMs)) && n <= tavan && !tutulan.has(anahtar)) {
        tutulan.set(anahtar, { mumlar: kopya(sirali), t: saat() });
        mum += sirali.length;
        for (const k of tutulan.keys()) { if (mum <= tavan) break; dusur(k) }
      }
      return kopya(sirali);
    },
  };
}

// ─── Y1-a · OLUŞAN MUM OKUYUCUSU (Y1-AKIS-ISCISI-NOTU-2026-11-10 §2 A; orkestra «ilerle» 11-10) ───

/**
 * Binance `klines` cevabının son satırı OLUŞAN mumdur: `v` ve alan 9 (taker alış) o ana kadarki gerçek kısmi değerdir.
 * Bu okuyucu YALNIZ o satırı verir ve `farkOkuyucu`dan AYRIDIR: kapanmış mum okuması, önbelleği ve kart ölçüsü
 * (`akisKartOlcusu`) buna hiç dokunmaz — oluşan değer ölçüye karışmaz, yalnız nöbet şeridinin `olusan` noktasına gider.
 *
 * Önbellek: anahtar `sembol|aralık|açılış|⌊simdi / OLUSAN_ONBELLEK_MS⌋` — aynı 2 sn diliminde N istemci tek istek
 * (Binance yükü N'den bağımsız; 3 sembol × 30/dk × ağırlık 2 ≈ 180/dk tavanı). Boş sonuç da (bütçe kapalı, ağ hatası)
 * o dilimde tutulur: aynı dilimde yeniden ağa gidilmez. Sembol-aralık başına yalnız son dilim tutulur.
 */
export const OLUSAN_ONBELLEK_MS = 2_000;

export interface OlusanOkuyucu {
  /** `simdiMs` anını içeren oluşan mum; borsa o mumu vermediyse (henüz işlem yok, delik, bütçe, ağ) null. Uydurmaz. */
  oku(sembol: string, aralik: string, simdiMs: number): Promise<FarkMumu | null>;
}

/** Varsayılan kaynak: P18 fark kapısı (`P18_SPOT_TAVANI`), ayrı ad `p18-olusan` (sayaç logunda ayırt edilir). */
export function olusanKaynagi(butce: MumButcesi | null = spotMumButcesi(P18_SPOT_TAVANI, 'p18-olusan')): FarkKaynagi {
  return binanceFarkKaynagi(KLINES_KAYNAK_URL, butce);
}

export function olusanOkuyucu(kaynak: FarkKaynagi = olusanKaynagi(), ayar: { omurMs?: number } = {}): OlusanOkuyucu {
  const omurMs = ayar.omurMs ?? OLUSAN_ONBELLEK_MS;
  const son = new Map<string, { dilim: string; p: Promise<FarkMumu | null> }>();
  return {
    oku(sembol, aralik, simdiMs) {
      const ms = iv(aralik);
      if (!Number.isSafeInteger(simdiMs) || simdiMs < 0) throw new RangeError(`train: oluşan mum anı ${simdiMs}`);
      const acilis = simdiMs - (simdiMs % ms);
      const yer = `${sembol}|${aralik}`;
      const dilim = `${acilis}|${Math.floor(simdiMs / omurMs)}`;
      const v = son.get(yer);
      if (v && v.dilim === dilim) return v.p.then((m) => (m ? { ...m } : null));
      const p = kaynak
        .getir(sembol, aralik, acilis, 1)
        .then((g) => g?.find((m) => m.acilisMs === acilis) ?? null)
        .catch(() => null);
      son.set(yer, { dilim, p });
      return p.then((m) => (m ? { ...m } : null));
    },
  };
}

/** X103: tik beklediği sürede biten okuma yok; kart bu tikte deneme yazmaz, sonraki tikte aynı okumayı yeniden sorar. */
export class FarkOkumasiSuruyor extends Error {
  constructor() {
    super('fark okuması sürüyor');
    this.name = 'FarkOkumasiSuruyor';
  }
}

/** X103: tik bu kadar bekler; ortak tikin 1 sn ritmi ve P10 denemeleri P18 okumasının arkasında kalmaz. */
export const BEKLEYEN_FARK_BEKLEME_MS = 250;
/** X103: bu süreyi aşan okuma «cevap yok» sayılır (`ISTEK_ZAMAN_ASIMI_MS` + bütçe payı): kart denemesi yazılır, tavan işler. */
export const BEKLEYEN_FARK_TAVAN_MS = 15_000;

export type TikFarkOkuyucusu = (sembol: string, aralik: string, basMs: number, n: number, simdiMs: number) => Promise<FarkMumu[] | null>;

/**
 * X103 (K1 ABD açılışı 11-09): tik başına sabit zaman aşımı yavaş okumayı «cevap yok» sayıyordu; kart 30 sn sonraki denemeye
 * kalıyor, istek arkada bitip önbelleğe yazıyordu (p95 36 sn). Burada okuma tik boyunca sürer: bitene dek `FarkOkumasiSuruyor`
 * (deneme yazılmaz, yeni ağ isteği açılmaz), bitince sonuç bir kez teslim edilir. Null da teslim edilir, kart bildiği gibi 30 sn dinlenir.
 */
export function tikTutmayanFark(
  oku: TikFarkOkuyucusu,
  ayar: { beklemeMs?: number; tavanMs?: number } = {},
): TikFarkOkuyucusu {
  const beklemeMs = ayar.beklemeMs ?? BEKLEYEN_FARK_BEKLEME_MS;
  const tavanMs = ayar.tavanMs ?? BEKLEYEN_FARK_TAVAN_MS;
  type Okuma = { t0: number; bitti: boolean; sonuc: FarkMumu[] | null; p: Promise<void> };
  const surenler = new Map<string, Okuma>();
  return async (sembol, aralik, basMs, n, simdiMs) => {
    const anahtar = `${sembol}|${aralik}|${basMs}|${n}`;
    for (const [k, v] of surenler) if (simdiMs - v.t0 > 2 * tavanMs) surenler.delete(k); // sahibi gitmiş kart (2×: kardeş okuma tavan teslimini kaçırmasın)
    let o = surenler.get(anahtar);
    if (!o) {
      const yeni: Okuma = { t0: simdiMs, bitti: false, sonuc: null, p: Promise.resolve() };
      yeni.p = oku(sembol, aralik, basMs, n, simdiMs).catch(() => null).then((r) => {
        yeni.sonuc = r;
        yeni.bitti = true;
      });
      surenler.set(anahtar, yeni);
      o = yeni;
    }
    if (!o.bitti && simdiMs - o.t0 > tavanMs) {
      surenler.delete(anahtar);
      return null;
    }
    let zaman: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([o.p, new Promise<void>((coz) => { zaman = setTimeout(coz, beklemeMs); })]);
    clearTimeout(zaman);
    if (!o.bitti) throw new FarkOkumasiSuruyor();
    surenler.delete(anahtar);
    return o.sonuc;
  };
}

/** Canlı örnek okuyucu (`canli.fiyat.ts › redisCanliOrnekler`): [basMs, sonMs] içindeki örnekler; Redis hatası → null. */
export interface CanliOrnekKaynagi {
  ornekler(sembol: string, basMs: number, sonMs: number): Promise<FiyatOrnegi[] | null>;
}

// ─── HAT: açık turları gruplar, sınırda mum alır, geri doldurur, VOID eder ───

/** Hattın gördüğü tur (tur.service doldurur). */
export interface HatTuru {
  id: string;
  sembol: string;
  aralik: string;
  /** Bu tura verilecek sıradaki mumun açılışı (örnek akışında: kanıt kapsamı + 1 ms). */
  siradakiMumMs: number;
  /** Örnek akışının kanıtı: `canli` (canlı 1s + boşlukta aggTrades) · `islem` (yalnız aggTrades — "ilk işlem" kuralı). */
  ornekKaynagi?: OrnekKipi;
  /** Olay saatli kalıp (P06): sıradaki olayın anı; o andan sonraki ilk gerçek fiyat örneği verilir. */
  olayMs?: number | null;
  /**
   * P08-perp (KARAR 40/41): `usdm-perp` — mark mumları + funding olayı `HatEki.perp`ten (`perpTuru`).
   * P15 (S-P15-M): `usdm-perp-islem` — perp SON-İŞLEM mumları `HatEki.perpIslem`den, genel grup yolunda (mark yok).
   */
  piyasa?: 'usdm-perp' | 'usdm-perp-islem';
  /** 4a: mum bekleyen öğesi yok (`TrainKalibi.uykuda`) → hat bu turu işlemez: mum isteği yok, yazım yok. */
  uykuda?: true;
  /**
   * S-P12-0 (P12-PLAN d1 E1 · K5): bu öğe tur değil, kapanmış turun SONRASI izlemesi (`SkTrainIzleme`; `id` izlemenin).
   * Ayrı hat grubunda (`sembol|aralık|kip|izleme`) — geride kalan izleme aynı sembolün açık turlarının imlecini
   * (`K0 = min(imleç)`) geri çekmez. Girdi/VOID `HatServisi.izlemeIsle`/`izlemeVoidEt`e gider.
   */
  izleme?: true;
}

/**
 * P08-perp hat kaynağı (`perp.kaynak.ts › perpGirdisi` — döngüsel içe aktarım olmasın diye
 * parametre): turun sıradaki girdileri (1m mark mumları + funding olayı) ya da eksik/bekleyen an.
 */
export interface PerpHatKaynagi {
  girdi(sembol: string, siradakiMs: number, olayMs: number | null, simdiMs: number): Promise<{ girdi: Mum[]; eksikMs: number | null; fundingBekliyorMs: number | null; eksikKaynak?: string }>;
}

export type OrnekKipi = 'canli' | 'islem';

export interface MumIsleSecenegi {
  /** Örnek akışı: kanıtın eksiksiz olduğu son an — tur kapanmadıysa imleç buraya ilerler (örnek gelmese de). */
  kapsamSonuMs?: number;
}

export interface HatServisi {
  acikTurlar(): Promise<HatTuru[]>;
  mumlariIsle(turId: string, mumlar: readonly Mum[], simdi: Date, secenek?: MumIsleSecenegi): Promise<unknown>;
  voidEt(turId: string, neden: string, ayrinti: Record<string, unknown>, simdi: Date): Promise<unknown>;
  /** TS-1b · B4: kalıbın kopuş yüklemi tutan açık turları VOID eder ("-" aralık dahil); VOID sayısını döner. */
  kopusTara?(simdi: Date): Promise<number>;
  /** S-P10-2 d1 (Z2): '-' aralıklı turların kaçan seri yeniden denemesi — tikin SONUNDA (mum işlemesi beklemez). */
  bekleyenTara?(simdi: Date): Promise<unknown>;
  /** S-P12-0: izleme öğesinin kanıtı (yalnız `HatTuru.izleme`). */
  izlemeIsle?(izlemeId: string, ornekler: readonly Mum[], simdi: Date, secenek?: MumIsleSecenegi): Promise<unknown>;
  /** S-P12-0: izleme kanıtı alınamadı (deneme tavanı) → `sonra = VOID`; tur ve sefer değişmez. */
  izlemeVoidEt?(izlemeId: string, neden: string, ayrinti: Record<string, unknown>, simdi: Date): Promise<unknown>;
}

/**
 * Mum içi işlem kaydı (aggTrades) alınamadı — VERİ EKSİĞİ (KARAR 33: deneme,
 * sonra VOID), kalıp kusuru değil. `tur.service › mumlariIsle` atar, hat yakalar.
 * S-P17-M (P17-PLAN d1 E1): kaydı alınamayan MUMUN kendisini taşır → VOID ayrıntısı
 * `eksikMum {o,h,l,c}` (kalıbın `kismiVoid`i yalnız o dakikaya uzanan bölgeyi düşürebilsin).
 */
export class IslemKaydiYok extends Error {
  constructor(readonly mum: Pick<Mum, 'openTime' | 'open' | 'high' | 'low' | 'close'>) {
    super(`train: işlem kaydı alınamadı (${mum.openTime})`);
    this.name = 'IslemKaydiYok';
    Object.setPrototypeOf(this, new.target.prototype);
  }

  get mumMs(): number {
    return this.mum.openTime;
  }
}

/** S-P17-M: işlem kaydı VOID'inin ayrıntısındaki eksik mum (yalnız `IslemKaydiYok`tan; mum boşluğunda yok). */
export interface EksikMum {
  o: number;
  h: number;
  l: number;
  c: number;
}

/**
 * Örnek akışı sabitleri (TS-1b · B8; Kaynak izi SZ1ZSKQ8 — KARAR 33 "sayıyı
 * TS-1 ölçer"; ölçüm DURUM'da, 2026-10-02):
 *  · `ORNEK_GECIKME_MS` — fiyat yazıcısı 500 ms'de bir yazar
 *    (`binance.service.ts` flush): bir tam periyot + eşit pay; bundan yeni
 *    örnek henüz yazılmamış olabilir, beklenir.
 *  · Boşluk eşiği = canlı tazelik sınırı `TAZE_MS` (TS-2a `canliBosluklari`).
 *  · `ORNEK_DENEME_ARALIGI_MS` — aynı boşluk için deneme aralığı = en küçük
 *    mum aralığı (1m; mum hattının "deneme aralığı = aralık" kuralı örneğin
 *    yedeği olan dakikaya uygulanır) ⇒ tavan 2 dk, 1m turuyla aynı.
 *  · `ORNEK_TIK_BASI_SAYFA` — bir tikte sembol başına en çok aggTrades sayfası
 *    (istek ağırlığı 4 ölçüldü → ≤ 20 ağırlık/tik; tavan 6000/dk IP). Kalan
 *    sonraki tikte, eksik SAYILMAZ.
 */
export const ORNEK_GECIKME_MS = 1_000;
export const ORNEK_DENEME_ARALIGI_MS = KLINE_ARALIK_MS['1m'];
export const ORNEK_TIK_BASI_SAYFA = 5;
/** S-P15-M: perp son-işlem grubunun anahtar öneki (spot `sembol|aralık` grubuyla karışmaz). */
export const PERP_ISLEM_ONEKI = 'perp-islem';

interface GrupDurumu {
  eksikMs: number;
  denemeler: number;
  sonrakiDenemeMs: number;
  /** S-P17-M: işlem kaydı eksik mumun OHLC'si (yalnız `IslemKaydiYok` yolunda). */
  eksikMum?: EksikMum;
}

export interface TikSonucu {
  /** Mum/örnek verilen tur sayısı. */
  islenen: number;
  /** Bu tikte VOID edilen tur (veri yok). */
  voidEdilen: number;
  /** Bu tikte düşen (sayılan) deneme. */
  dusenDeneme: number;
  /** Kaynağa giden grup sorgusu. */
  sorgu: number;
  /** Kopuş yüklemiyle VOID edilen tur (B4). */
  kopusVoid: number;
}

export interface HatEki {
  /** Örnek akışı: canlı `1s` örnekleri (`redisCanliOrnekler`). */
  canli?: CanliOrnekKaynagi;
  /** Örnek boşlukları + mum içi sıra: Binance aggTrades (`binanceIslemKaydi`). */
  islemKaydi?: IslemKaydiKaynagi;
  /** Boşluk eşiği; varsayılan `strike.fiyat.ts › TAZE_MS`. */
  tazeMs?: number;
  /** P08-perp: USDⓈ-M mark mumları + funding kaydı. */
  perp?: PerpHatKaynagi;
  /** P15 (`usdm-perp-islem`): USDⓈ-M perp son-işlem mumları (`fapi/v1/klines`). */
  perpIslem?: MumKaynagi;
}

export class MumHatti {
  /** (sembol|aralık) → eksik mum deneme durumu. Süreç yeniden başlarsa sayaç sıfırlanır (tur daha UZUN bekler, kısa değil). */
  private readonly gruplar = new Map<string, GrupDurumu>();
  /** İşlerken hata veren tur (kalıp kusuru) — veri eksiği DEĞİL: VOID edilmez, aralıkla yeniden denenir. */
  private readonly hataliTurlar = new Map<string, number>();
  /** Mum içi işlem kaydı alınamayan tur → deneme durumu (KARAR 33). */
  private readonly kayitBekleyen = new Map<string, GrupDurumu>();
  private readonly tazeMs: number;

  constructor(
    private readonly servis: HatServisi,
    private readonly kaynak: MumKaynagi,
    private readonly ek: HatEki = {},
  ) {
    this.tazeMs = ek.tazeMs ?? TAZE_MS;
  }

  /** Test/ölçüm: grubun bekleyen deneme durumu. */
  grupDurumu(sembol: string, aralik: string, kip: OrnekKipi = 'canli'): Readonly<GrupDurumu> | undefined {
    return this.gruplar.get(ornekAraligiMi(aralik) ? `${sembol}|${aralik}|${kip}` : `${sembol}|${aralik}`);
  }

  /** Test/ölçüm: işlem kaydı bekleyen turun deneme durumu. */
  kayitDurumu(turId: string): Readonly<GrupDurumu> | undefined {
    return this.kayitBekleyen.get(turId);
  }

  async tikle(simdi: Date): Promise<TikSonucu> {
    const t = simdi.getTime();
    const sonuc: TikSonucu = { islenen: 0, voidEdilen: 0, dusenDeneme: 0, sorgu: 0, kopusVoid: 0 };
    for (const [id, bitis] of this.hataliTurlar) if (bitis <= t) this.hataliTurlar.delete(id);
    if (this.servis.kopusTara) sonuc.kopusVoid = await this.servis.kopusTara(simdi);

    const gruplar = new Map<string, HatTuru[]>();
    for (const tur of await this.servis.acikTurlar()) {
      if (aralikMs(tur.aralik) === null || this.hataliTurlar.has(tur.id)) continue; // anlık kalıp (P07) mum beklemez
      if (tur.uykuda) continue; // 4a: uykudaki tur mum beklemez (yeni öğe gelince imleç `uyananImlec` ile atlar)
      const kb = this.kayitBekleyen.get(tur.id);
      if (kb && t < kb.sonrakiDenemeMs) continue;
      if (tur.piyasa === 'usdm-perp') {
        await this.perpTuru(tur, simdi, sonuc); // tur başına (P08: oyuncu başına tek pozisyon)
        continue;
      }
      // S-P15-M: perp son-işlem turu genel grup yolunda, ama spot grubuyla AYNI anahtarı paylaşmaz (kaynak ayrı).
      const onek = tur.piyasa === 'usdm-perp-islem' ? `${PERP_ISLEM_ONEKI}|` : '';
      const k = (ornekAraligiMi(tur.aralik) ? `${tur.sembol}|${tur.aralik}|${tur.ornekKaynagi ?? 'canli'}` : `${onek}${tur.sembol}|${tur.aralik}`) + (tur.izleme ? '|izleme' : '');
      gruplar.set(k, [...(gruplar.get(k) ?? []), tur]);
    }

    const W = t - ORNEK_GECIKME_MS;
    for (const [anahtar, turlar] of gruplar) {
      if (ornekAraligiMi(turlar[0]!.aralik)) {
        await this.ornekGrubu(anahtar, turlar, simdi, sonuc);
        continue;
      }
      const { sembol, aralik } = turlar[0]!;
      const kaynak = turlar[0]!.piyasa === 'usdm-perp-islem' ? this.ek.perpIslem : this.kaynak;
      if (!kaynak) {
        logger.error('sk.train.perp_islem_kaynagi_yok', { sembol, aralik, turlar: turlar.length }); // tur bekler, VOID edilmez
        continue;
      }
      const ms = iv(aralik);
      const sonHazir = sonHazirMumMs(aralik, t);
      const gerekli = Math.min(...turlar.map((x) => x.siradakiMumMs));
      const olayVar = turlar.some((x) => x.olayMs !== undefined && x.olayMs !== null && x.olayMs <= W);
      if (gerekli > sonHazir && !olayVar) continue;
      const durum = this.gruplar.get(anahtar);
      if (durum && t < durum.sonrakiDenemeMs) continue;

      let mumlar: Mum[] = [];
      let eksikMs: number | null = null;
      if (gerekli <= sonHazir) {
        sonuc.sorgu += 1;
        ({ mumlar, eksikMs } = await kapanmisMumlar(kaynak, sembol, aralik, gerekli, sonHazir, t));
      }
      const sonraki = new Map<string, number>();
      for (const tur of turlar) {
        const bas = (tur.siradakiMumMs - gerekli) / ms;
        let kendi: Mum[] = Number.isInteger(bas) && bas >= 0 ? mumlar.slice(bas) : [];
        sonraki.set(tur.id, tur.siradakiMumMs + kendi.length * ms);
        if (tur.olayMs !== undefined && tur.olayMs !== null && tur.olayMs <= W) {
          // Olay saatli kalıp (P06): olaydan sonraki İLK gerçek fiyat örneği; ondan sonraki mumlar bu tikte verilmez
          // (kalıp örneği işleyince sıradaki olay değişir — sıra bozulmasın).
          const o = await this.olayOrnegi(sembol, tur.olayMs, W, sonuc);
          if (o === null) {
            await this.kayitEksigi(tur, tur.olayMs, simdi, sonuc);
            continue;
          }
          if (o === 'yok') {
            kendi = kendi.filter((m) => m.openTime <= tur.olayMs!); // olaya dek mumlar; olay bekler
          } else {
            // Örnek, kendinden ÖNCE kapanan bütün mumlar verilmeden gitmez (sonra gelen mum imleç süzgecine takılırdı).
            const once = kendi.filter((m) => m.openTime <= o.openTime);
            const kapsam = tur.siradakiMumMs + once.filter((m) => m.closeTime < o.openTime).length * ms;
            kendi = kapsam >= Math.floor(o.openTime / ms) * ms ? [...once, o] : once;
          }
        }
        if (kendi.length === 0) continue;
        await this.turuIsle(tur, kendi, simdi, sonuc);
      }

      if (eksikMs === null) {
        this.gruplar.delete(anahtar);
        continue;
      }
      const yeni: GrupDurumu = durum && durum.eksikMs === eksikMs ? { ...durum } : { eksikMs, denemeler: 0, sonrakiDenemeMs: 0 };
      yeni.denemeler += 1;
      sonuc.dusenDeneme += 1;
      logger.warn('sk.train.mum_eksik', { sembol, aralik, eksikMs, deneme: yeni.denemeler });
      if (yeni.denemeler < GERI_DOLUM_DENEME) {
        yeni.sonrakiDenemeMs = t + denemeAraligiMs(aralik);
        this.gruplar.set(anahtar, yeni);
        continue;
      }
      this.gruplar.delete(anahtar);
      for (const tur of turlar) {
        if ((sonraki.get(tur.id) ?? tur.siradakiMumMs) > eksikMs) continue; // eksik mumu beklemiyor
        await this.voidEt(tur, { sembol, aralik, eksikMumMs: eksikMs, deneme: yeni.denemeler }, simdi, sonuc);
      }
    }
    // S-P10-2 d1 (Z2): kaçan seri denemeleri en sonda — Binance askıdayken öteki derslerin mumları bu tikte işlenmiş olur.
    if (this.servis.bekleyenTara) {
      try {
        await this.servis.bekleyenTara(simdi);
      } catch (error) {
        logger.error('sk.train.bekleyen_tara_failed', { error: String((error as Error)?.message ?? error) });
      }
    }
    return sonuc;
  }

  /**
   * P08-perp turu (KARAR 40/41 · 33): kapanmış 1m MARK mumları sırayla; funding anı geldiyse anı biten
   * mumdan sonra gerçek funding kaydı (olay), sonra anın ötesindeki mumlar. Mum ya da kayıt alınamazsa
   * (ya da kayıt yayımlanmadıysa) tur başına deneme (`kayitEksigi`: aralık arayla, GERI_DOLUM_DENEME),
   * tavanda VOID "veri yok". Kaynak yapılandırılmadıysa tur bekler (VOID edilmez).
   */
  private async perpTuru(tur: HatTuru, simdi: Date, sonuc: TikSonucu): Promise<void> {
    if (!this.ek.perp) {
      logger.error('sk.train.perp_kaynagi_yok', { turId: tur.id });
      return;
    }
    const t = simdi.getTime();
    if (tur.siradakiMumMs > sonHazirMumMs(tur.aralik, t) && (tur.olayMs === undefined || tur.olayMs === null || tur.olayMs > t)) return;
    sonuc.sorgu += 1;
    const g = await this.ek.perp.girdi(tur.sembol, tur.siradakiMumMs, tur.olayMs ?? null, t);
    if (g.girdi.length > 0) await this.turuIsle(tur, g.girdi, simdi, sonuc);
    const eksik = g.eksikMs ?? g.fundingBekliyorMs;
    if (eksik !== null) await this.kayitEksigi(tur, eksik, simdi, sonuc, g.eksikKaynak ?? 'markPriceKlines');
  }

  /**
   * Olay anından (dahil) sonraki İLK gerçek fiyat örneği (P06 "o anın canlı
   * fiyatı"): olaydan sonra `tazeMs` içinde canlı `1s` örneği varsa o; yoksa
   * (kopuş, ya da 10 dk saklamanın gerisi) Binance aggTrades'te olaydan
   * sonraki ilk işlem. Henüz işlem yoksa 'yok' (beklenir — gerçek); kaynak
   * cevap vermezse null (deneme, sonra VOID).
   */
  private async olayOrnegi(sembol: string, olayMs: number, W: number, sonuc: TikSonucu): Promise<FiyatOrnegi | 'yok' | null> {
    const canli = this.ek.canli ? await this.ek.canli.ornekler(sembol, olayMs, Math.min(W, olayMs + this.tazeMs)) : null;
    if (canli && canli.length > 0) return canli[0]!;
    if (!this.ek.islemKaydi) return null;
    let bas = olayMs;
    for (let i = 0; i < ORNEK_TIK_BASI_SAYFA && bas <= W; i++) {
      sonuc.sorgu += 1;
      const k = await this.ek.islemKaydi.getir(sembol, bas, W, 1);
      if (!k) return null;
      if (k.ornekler.length > 0) return k.ornekler[0]!;
      if (k.tamamMs >= W) return 'yok';
      bas = k.tamamMs + 1;
    }
    return 'yok'; // bu tikin bütçesi bitti: sonraki tik (eksik sayılmaz)
  }

  private async voidEt(tur: Pick<HatTuru, 'id' | 'izleme'>, ayrinti: Record<string, unknown>, simdi: Date, sonuc: TikSonucu): Promise<void> {
    const turId = tur.id;
    try {
      if (tur.izleme) {
        if (!this.servis.izlemeVoidEt) return; // izleme yolu yapılandırılmadı: öğe bekler (VOID edilmez)
        await this.servis.izlemeVoidEt(turId, VOID_NEDENI, ayrinti, simdi);
      } else await this.servis.voidEt(turId, VOID_NEDENI, ayrinti, simdi);
      sonuc.voidEdilen += 1;
    } catch (error) {
      logger.error('sk.train.void_failed', { turId, error: String((error as Error)?.message ?? error) });
    }
  }

  /** Turun işlem kaydı / olay örneği alınamadı: deneme sayacı (KARAR 33), tavanda VOID. */
  private async kayitEksigi(tur: HatTuru, mumMs: number, simdi: Date, sonuc: TikSonucu, kaynak = 'aggTrades', eksikMum?: EksikMum): Promise<void> {
    const t = simdi.getTime();
    const onceki = this.kayitBekleyen.get(tur.id);
    const d: GrupDurumu = onceki && onceki.eksikMs === mumMs ? { ...onceki } : { eksikMs: mumMs, denemeler: 0, sonrakiDenemeMs: 0 };
    // S-P17-M (iniş denetimi notu): mum yalnız BU denemeden gelir — önceki denemenin mumu aynı ms'de başka bir
    // yoldan (olay örneği · perp) gelen eksikliğe taşınmaz.
    if (eksikMum) d.eksikMum = eksikMum;
    else delete d.eksikMum;
    d.denemeler += 1;
    sonuc.dusenDeneme += 1;
    logger.warn('sk.train.islem_kaydi_eksik', { turId: tur.id, sembol: tur.sembol, aralik: tur.aralik, mumMs, deneme: d.denemeler });
    if (d.denemeler < GERI_DOLUM_DENEME) {
      d.sonrakiDenemeMs = t + denemeAraligiMs(tur.aralik);
      this.kayitBekleyen.set(tur.id, d);
      return;
    }
    this.kayitBekleyen.delete(tur.id);
    await this.voidEt(
      tur,
      { sembol: tur.sembol, aralik: tur.aralik, eksikMumMs: mumMs, kaynak, deneme: d.denemeler, ...(d.eksikMum ? { eksikMum: d.eksikMum } : {}) },
      simdi,
      sonuc,
    );
  }

  /** Bir tura girdi ver; kalıp kusuru → bekleme, işlem kaydı yok → deneme sayacı (sonra VOID). */
  private async turuIsle(tur: HatTuru, girdi: readonly Mum[], simdi: Date, sonuc: TikSonucu, secenek?: MumIsleSecenegi): Promise<void> {
    const t = simdi.getTime();
    try {
      if (tur.izleme) {
        if (!this.servis.izlemeIsle) return; // izleme yolu yapılandırılmadı
        await this.servis.izlemeIsle(tur.id, girdi, simdi, secenek);
      } else await this.servis.mumlariIsle(tur.id, girdi, simdi, secenek);
      this.kayitBekleyen.delete(tur.id);
      sonuc.islenen += 1;
    } catch (error) {
      if (error instanceof IslemKaydiYok) {
        const m = error.mum;
        await this.kayitEksigi(tur, error.mumMs, simdi, sonuc, 'aggTrades', { o: m.open, h: m.high, l: m.low, c: m.close });
        return;
      }
      this.hataliTurlar.set(tur.id, t + denemeAraligiMs(tur.aralik));
      logger.error('sk.train.tur_isleme_failed', { turId: tur.id, error: String((error as Error)?.message ?? error) });
    }
  }

  /**
   * ÖRNEK AKIŞI (B8; TS-2a arayüzü). İki kip (kalıp seçer, `KalipEki.ornekKaynagi`):
   *  · `canli` (varsayılan): kanıt = canlı `1s` örnekleri; ardışık iki kanıt
   *    arasında `tazeMs`ten uzun boşluk varsa (canlı akış koptu, ya da 10 dk
   *    saklamanın gerisinde kalındı) o aralığın Binance aggTrades kaydı araya
   *    girer (boş cevap = o aralıkta işlem YOK, gerçek). Kısa kuyruk (< tazeMs)
   *    kanıtsızdır: imleç son kanıtta kalır, bir sonraki tik bakar.
   *  · `islem`: kanıt = YALNIZ aggTrades ("ilk işlem" kuralı, P01/P05: canlı
   *    örnek 500 ms'nin SON fiyatıdır; ölçüm 2026-10-02: 30 dk'da BTC
   *    yuvalarının %43'ünde yuva içinde son fiyattan farklı işlem var, en çok
   *    2,8 bps — ETH 5,9 · SOL 6,7 — güvenli bir "yakınlık" eşiği yok).
   *    İstek yalnız kapsam `tazeMs`ten uzun açılınca (≤ 12 istek/dk/sembol).
   * Kayıt alınamazsa kanıt boşluğun başında durur → `GERI_DOLUM_DENEME`
   * deneme, `ORNEK_DENEME_ARALIGI_MS` arayla → bekleyen turlar VOID "veri yok".
   * Ara değer/tahmin yok.
   */
  private async ornekGrubu(anahtar: string, turlar: HatTuru[], simdi: Date, sonuc: TikSonucu): Promise<void> {
    const t = simdi.getTime();
    const { sembol } = turlar[0]!;
    const kip: OrnekKipi = turlar[0]!.ornekKaynagi ?? 'canli';
    const { canli, islemKaydi } = this.ek;
    if (!islemKaydi || (kip === 'canli' && !canli)) {
      logger.error('sk.train.ornek_kaynagi_yok', { sembol, kip }); // yapılandırma kusuru: tur bekler, VOID edilmez
      return;
    }
    const durum = this.gruplar.get(anahtar);
    if (durum && t < durum.sonrakiDenemeMs) return;
    const W = t - ORNEK_GECIKME_MS;
    const K0 = Math.min(...turlar.map((x) => x.siradakiMumMs - 1));
    if (W <= K0 || (kip === 'islem' && W - K0 <= this.tazeMs)) return;

    sonuc.sorgu += 1;
    const akis: FiyatOrnegi[] = [];
    let K = K0;
    let butce = ORNEK_TIK_BASI_SAYFA;
    let dur = false;
    let eksik: { bas: number; son: number } | null = null;
    /** (a, son] işlem kaydıyla doldurulur; tamamsa true. */
    const doldur = async (a: number, son: number): Promise<boolean> => {
      if (son <= a) return true;
      if (butce <= 0) {
        dur = true; // bu tikin bütçesi bitti: sonraki tik (eksik değil)
        return false;
      }
      const k = await islemKaydi.getir(sembol, a + 1, son, butce);
      if (!k) {
        eksik = { bas: a, son };
        dur = true;
        return false;
      }
      butce -= k.sayfa;
      akis.push(...k.ornekler);
      K = Math.max(K, k.tamamMs);
      if (k.tamamMs < son) {
        dur = true;
        return false;
      }
      return true;
    };
    if (kip === 'islem') {
      await doldur(K0, W);
    } else {
      const canliOrnekler = (await canli!.ornekler(sembol, K0 + 1, W)) ?? [];
      for (const o of canliOrnekler) {
        if (o.openTime <= K) continue;
        if (o.openTime - K > this.tazeMs && !(await doldur(K, o.openTime - 1))) break;
        akis.push(o);
        K = o.openTime;
      }
      if (!dur && W - K > this.tazeMs) await doldur(K, W);
    }

    for (const tur of turlar) {
      const kt = tur.siradakiMumMs - 1;
      if (K <= kt) continue;
      const kendi = akis.filter((o) => o.openTime > kt && o.openTime <= K).sort(kanitSirasi);
      await this.turuIsle(tur, kendi, simdi, sonuc, { kapsamSonuMs: K });
    }

    const e = eksik as { bas: number; son: number } | null;
    if (e === null) {
      this.gruplar.delete(anahtar);
      return;
    }
    const yeni: GrupDurumu = durum && durum.eksikMs === e.bas ? { ...durum } : { eksikMs: e.bas, denemeler: 0, sonrakiDenemeMs: 0 };
    yeni.denemeler += 1;
    sonuc.dusenDeneme += 1;
    logger.warn('sk.train.ornek_eksik', { sembol, kip, basMs: e.bas, sonMs: e.son, deneme: yeni.denemeler });
    if (yeni.denemeler < GERI_DOLUM_DENEME) {
      yeni.sonrakiDenemeMs = t + ORNEK_DENEME_ARALIGI_MS;
      this.gruplar.set(anahtar, yeni);
      return;
    }
    this.gruplar.delete(anahtar);
    for (const tur of turlar) {
      if (tur.siradakiMumMs - 1 >= e.son) continue; // boşluğun ötesinde kanıtı var
      await this.voidEt(tur, { sembol, aralik: ORNEK_ARALIGI, eksikMs: e.bas, eksikSonMs: e.son, kaynak: 'aggTrades', deneme: yeni.denemeler }, simdi, sonuc);
    }
  }
}
